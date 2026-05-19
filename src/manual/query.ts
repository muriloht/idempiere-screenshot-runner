import type pg from "pg";
import { actionTypeCaseSql } from "../db/action-type.js";
import type { ManualConfig } from "../types.js";
import { isDocumentedType } from "./categories.js";
import type { PartialManualLabels } from "./labels.js";
import type { ManualIndexItem, ManualPage, ProcessParameter, WindowField, WindowTab, WorkflowNode } from "./model.js";

const typeSql = actionTypeCaseSql("m.action", "'Menu'");

export async function assertLanguageInstalled(client: pg.Client, language: string): Promise<void> {
  const result = await client.query<{ count: string }>(
    "select count(*)::text as count from ad_language where ad_language = $1 and isactive = 'Y'",
    [language]
  );
  if (Number(result.rows[0]?.count ?? "0") === 0) {
    throw new Error(
      `Language '${language}' not found in iDempiere (ad_language). Configure manual.language to an installed AD language code.`
    );
  }
}

export async function fetchDictionaryLabels(client: pg.Client, language: string): Promise<PartialManualLabels> {
  const sql = `
    with elements(key, columnname) as (values
      ('name', 'Name'),
      ('description', 'Description'),
      ('help', 'Help'),
      ('class', 'Classname'),
      ('tabLevel', 'TabLevel'),
      ('created', 'Created'),
      ('updated', 'Updated')
    ),
    tables(key, tablename) as (values
      ('typeWindow', 'AD_Window'),
      ('typeProcess', 'AD_Process'),
      ('typeForm', 'AD_Form'),
      ('typeWorkflow', 'AD_Workflow'),
      ('typeTask', 'AD_Task'),
      ('typeInfo', 'AD_InfoWindow'),
      ('tab', 'AD_Tab')
    ),
    messages(key, msgvalue) as (values
      ('typeReport', 'Report'),
      ('zoom', 'Zoom')
    )
    select e.key as key, coalesce(nullif(et.name, ''), ae.name) as value
    from elements e
    join ad_element ae on lower(ae.columnname) = lower(e.columnname)
    left join ad_element_trl et on et.ad_element_id = ae.ad_element_id and et.ad_language = $1 and et.istranslated = 'Y'
    union all
    select t.key, coalesce(nullif(att.name, ''), atb.name)
    from tables t
    join ad_table atb on lower(atb.tablename) = lower(t.tablename)
    left join ad_table_trl att on att.ad_table_id = atb.ad_table_id and att.ad_language = $1 and att.istranslated = 'Y'
    union all
    select m.key, coalesce(nullif(mt.msgtext, ''), msg.msgtext)
    from messages m
    join ad_message msg on msg.value = m.msgvalue
    left join ad_message_trl mt on mt.ad_message_id = msg.ad_message_id and mt.ad_language = $1 and mt.istranslated = 'Y'
  `;
  const result = await client.query<{ key: string; value: string | null }>(sql, [language]);
  const labels: PartialManualLabels = {};
  for (const row of result.rows) {
    if (row.value && row.value.length > 0) {
      (labels as Record<string, string>)[row.key] = row.value;
    }
  }
  return labels;
}

export async function fetchManualPages(
  client: pg.Client,
  config: ManualConfig,
  schema: string,
  adLanguage: string
): Promise<ManualPage[]> {
  const simple = await fetchSimplePages(client, config, adLanguage);
  const windows = await fetchWindows(client, config, schema, adLanguage);
  const parameters = await fetchParameters(client, config);
  const nodes = await fetchWorkflowNodes(client, config);

  const pageMap = new Map<string, ManualPage>();
  for (const page of [...simple, ...windows]) {
    pageMap.set(`${page.type}:${page.id}`, page);
  }

  for (const page of pageMap.values()) {
    if (page.type === "Process" || page.type === "Report") {
      page.parameters = parameters.get(page.id) ?? [];
    } else if (page.type === "Workflow") {
      page.nodes = nodes.get(page.id) ?? [];
    }
  }

  return [...pageMap.values()].sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
}

export async function fetchManualIndex(client: pg.Client, config: ManualConfig): Promise<ManualIndexItem[]> {
  const sql = `
    with recursive fullmenu(node_id, parent_id, depth, seqno, path) as (
      select n.node_id, n.parent_id, 1, n.seqno, array[row(n.seqno,n.node_id)]
      from ad_treenodemm n
      where ad_tree_id = $3 and n.parent_id = 0
      union all
      select n.node_id, n.parent_id, fm.depth + 1, n.seqno, path || row(n.seqno,n.node_id)
      from ad_treenodemm n
      join fullmenu fm on fm.node_id = n.parent_id
      where ad_tree_id = $3
    )
    select
      n.depth,
      m.issummary,
      case m.action
        when 'F' then coalesce(ftrl.name, f.name)
        when 'P' then coalesce(ptrl.name, p.name)
        when 'R' then coalesce(ptrl.name, p.name)
        when 'T' then coalesce(ttrl.name, t.name)
        when 'W' then coalesce(wtrl.name, w.name)
        when 'X' then coalesce(xtrl.name, x.name)
        when 'I' then coalesce(itrl.name, i.name)
        else coalesce(mtrl.name, m.name)
      end as name,
      case m.action
        when 'F' then f.name
        when 'P' then p.name
        when 'R' then p.name
        when 'T' then t.name
        when 'W' then w.name
        when 'X' then x.name
        when 'I' then i.name
        else m.name
      end as technical_name,
      ${typeSql} as type,
      coalesce(
        case
          when x.classname is not null and $2::text is not null
            then '[' || x.classname || '](' || $2 || '/' || replace(x.classname, '.', '/') || '.html)'
          when x.classname is not null then x.classname
        end,
        case
          when p.classname is not null and $2::text is not null
            then '[' || p.classname || '](' || $2 || '/' || replace(p.classname, '.', '/') || '.html)'
          when p.classname is not null then p.classname
        end,
        p.procedurename,
        t.os_command,
        replace(i.fromclause, chr(10), ' '),
        window_tables.tables,
        ''
      ) as technical,
      coalesce(p.ad_process_id, x.ad_form_id, t.ad_task_id, w.ad_window_id, f.ad_workflow_id, i.ad_infowindow_id) as source_id
    from fullmenu n
    join ad_menu m on n.node_id = m.ad_menu_id
    left join ad_menu_trl mtrl on mtrl.ad_language = $1 and mtrl.ad_menu_id = m.ad_menu_id and mtrl.istranslated = 'Y'
    left join ad_process p on m.ad_process_id = p.ad_process_id and p.isactive = 'Y'
    left join ad_process_trl ptrl on ptrl.ad_language = $1 and ptrl.ad_process_id = p.ad_process_id and ptrl.istranslated = 'Y'
    left join ad_form x on m.ad_form_id = x.ad_form_id and x.isactive = 'Y'
    left join ad_form_trl xtrl on xtrl.ad_language = $1 and xtrl.ad_form_id = x.ad_form_id and xtrl.istranslated = 'Y'
    left join ad_task t on m.ad_task_id = t.ad_task_id and t.isactive = 'Y'
    left join ad_task_trl ttrl on ttrl.ad_language = $1 and ttrl.ad_task_id = t.ad_task_id and ttrl.istranslated = 'Y'
    left join ad_window w on m.ad_window_id = w.ad_window_id and w.isactive = 'Y'
    left join ad_window_trl wtrl on wtrl.ad_language = $1 and wtrl.ad_window_id = w.ad_window_id and wtrl.istranslated = 'Y'
    left join ad_workflow f on m.ad_workflow_id = f.ad_workflow_id and f.isactive = 'Y'
    left join ad_workflow_trl ftrl on ftrl.ad_language = $1 and ftrl.ad_workflow_id = f.ad_workflow_id and ftrl.istranslated = 'Y'
    left join ad_infowindow i on m.ad_infowindow_id = i.ad_infowindow_id and i.isactive = 'Y'
    left join ad_infowindow_trl itrl on itrl.ad_language = $1 and itrl.ad_infowindow_id = i.ad_infowindow_id and itrl.istranslated = 'Y'
    left join lateral (
      select string_agg(lower(tbl.tablename), chr(10) order by tbl.tablename) as tables
      from ad_tab tab
      join ad_table tbl on tbl.ad_table_id = tab.ad_table_id
      where tab.ad_window_id = m.ad_window_id and tab.isactive = 'Y'
    ) window_tables on true
    where m.isactive = 'Y'
    order by n.path
  `;

  const javadocBase = config.javadocBaseUrl ? config.javadocBaseUrl.replace(/\/$/, "") : null;
  const result = await client.query(sql, [config.language, javadocBase, config.menuTreeId]);
  return result.rows.map((row) => ({
    depth: Number(row.depth),
    isSummary: row.issummary === "Y",
    name: string(row.name),
    technicalName: string(row.technical_name),
    type: string(row.type),
    technical: string(row.technical),
    sourceId: numberOrNull(row.source_id)
  }));
}

async function fetchSimplePages(client: pg.Client, config: ManualConfig, adLanguage: string): Promise<ManualPage[]> {
  const sql = `
    select type, id, name, technical_name, screenshot_name, created, updated, description, help, classname, ad_menu_id
    from (
      select 'Process' as type, p.ad_process_id as id, coalesce(pt.name, p.name) as name,
             p.name as technical_name,
             coalesce(mt.name, m.name) as screenshot_name,
             to_char(p.created, 'dd/mm/YYYY') as created, to_char(p.updated, 'dd/mm/YYYY') as updated,
             coalesce(pt.description, p.description, '') as description, coalesce(pt.help, p.help, '') as help,
             p.classname, m.ad_menu_id
      from ad_menu m
      join ad_process p on p.ad_process_id = m.ad_process_id
      left join ad_menu_trl mt on mt.ad_language = $2 and mt.ad_menu_id = m.ad_menu_id and mt.istranslated = 'Y'
      left join ad_process_trl pt on pt.ad_language = $1 and pt.ad_process_id = p.ad_process_id and pt.istranslated = 'Y'
      where m.action = 'P' and m.isactive = 'Y'
      union all
      select 'Report', p.ad_process_id, coalesce(pt.name, p.name),
             p.name,
             coalesce(mt.name, m.name),
             to_char(p.created, 'dd/mm/YYYY'), to_char(p.updated, 'dd/mm/YYYY'),
             coalesce(pt.description, p.description, ''), coalesce(pt.help, p.help, ''),
             p.classname, m.ad_menu_id
      from ad_menu m
      join ad_process p on p.ad_process_id = m.ad_process_id
      left join ad_menu_trl mt on mt.ad_language = $2 and mt.ad_menu_id = m.ad_menu_id and mt.istranslated = 'Y'
      left join ad_process_trl pt on pt.ad_language = $1 and pt.ad_process_id = p.ad_process_id and pt.istranslated = 'Y'
      where m.action = 'R' and m.isactive = 'Y'
      union all
      select 'Form', f.ad_form_id, coalesce(ft.name, f.name),
             f.name,
             coalesce(mt.name, m.name),
             to_char(f.created, 'dd/mm/YYYY'), to_char(f.updated, 'dd/mm/YYYY'),
             coalesce(ft.description, f.description, ''), coalesce(ft.help, f.help, ''),
             f.classname, m.ad_menu_id
      from ad_menu m
      join ad_form f on f.ad_form_id = m.ad_form_id
      left join ad_menu_trl mt on mt.ad_language = $2 and mt.ad_menu_id = m.ad_menu_id and mt.istranslated = 'Y'
      left join ad_form_trl ft on ft.ad_language = $1 and ft.ad_form_id = f.ad_form_id and ft.istranslated = 'Y'
      where m.action = 'X' and m.isactive = 'Y'
      union all
      select 'Workflow', w.ad_workflow_id, coalesce(wt.name, w.name),
             w.name,
             coalesce(mt.name, m.name),
             to_char(w.created, 'dd/mm/YYYY'), to_char(w.updated, 'dd/mm/YYYY'),
             coalesce(wt.description, w.description, ''), coalesce(wt.help, w.help, ''),
             null::text, m.ad_menu_id
      from ad_menu m
      join ad_workflow w on w.ad_workflow_id = m.ad_workflow_id
      left join ad_menu_trl mt on mt.ad_language = $2 and mt.ad_menu_id = m.ad_menu_id and mt.istranslated = 'Y'
      left join ad_workflow_trl wt on wt.ad_language = $1 and wt.ad_workflow_id = w.ad_workflow_id and wt.istranslated = 'Y'
      where m.action = 'F' and m.isactive = 'Y'
      union all
      select 'Task', t.ad_task_id, coalesce(tt.name, t.name),
             t.name,
             coalesce(mt.name, m.name),
             to_char(t.created, 'dd/mm/YYYY'), to_char(t.updated, 'dd/mm/YYYY'),
             coalesce(tt.description, t.description, ''), coalesce(tt.help, t.help, ''),
             null::text, m.ad_menu_id
      from ad_menu m
      join ad_task t on t.ad_task_id = m.ad_task_id
      left join ad_menu_trl mt on mt.ad_language = $2 and mt.ad_menu_id = m.ad_menu_id and mt.istranslated = 'Y'
      left join ad_task_trl tt on tt.ad_language = $1 and tt.ad_task_id = t.ad_task_id and tt.istranslated = 'Y'
      where m.action = 'T' and m.isactive = 'Y'
      union all
      select 'Info', i.ad_infowindow_id, coalesce(it.name, i.name),
             i.name,
             coalesce(mt.name, m.name),
             to_char(i.created, 'dd/mm/YYYY'), to_char(i.updated, 'dd/mm/YYYY'),
             coalesce(it.description, i.description, ''), coalesce(it.help, i.help, ''),
             null::text, m.ad_menu_id
      from ad_menu m
      join ad_infowindow i on i.ad_infowindow_id = m.ad_infowindow_id
      left join ad_menu_trl mt on mt.ad_language = $2 and mt.ad_menu_id = m.ad_menu_id and mt.istranslated = 'Y'
      left join ad_infowindow_trl it on it.ad_language = $1 and it.ad_infowindow_id = i.ad_infowindow_id and it.istranslated = 'Y'
      where m.action = 'I' and m.isactive = 'Y'
    ) pages
    order by type, id, ad_menu_id
  `;

  const result = await client.query(sql, [config.language, adLanguage]);
  return groupPagesByObject(result.rows);
}

async function fetchWindows(
  client: pg.Client,
  config: ManualConfig,
  schema: string,
  adLanguage: string
): Promise<ManualPage[]> {
  const windowSql = `
    select
      'Window' as type,
      w.ad_window_id as id,
      coalesce(wt.name, w.name) as name,
      w.name as technical_name,
      coalesce(mt.name, m.name) as screenshot_name,
      to_char(w.created, 'dd/mm/YYYY') as created,
      to_char(w.updated, 'dd/mm/YYYY') as updated,
      coalesce(wt.description, w.description, '') as description,
      coalesce(wt.help, w.help, '') as help,
      null::text as classname,
      m.ad_menu_id
    from ad_menu m
    join ad_window w on w.ad_window_id = m.ad_window_id
    left join ad_menu_trl mt on mt.ad_language = $2 and mt.ad_menu_id = m.ad_menu_id and mt.istranslated = 'Y'
    left join ad_window_trl wt on wt.ad_language = $1 and wt.ad_window_id = w.ad_window_id and wt.istranslated = 'Y'
    where m.action = 'W' and m.isactive = 'Y'
    order by w.ad_window_id, m.ad_menu_id
  `;
  const tabSql = `
    select
      t.ad_window_id,
      t.ad_tab_id,
      coalesce(tt.name, t.name) as name,
      to_char(t.created, 'dd/mm/YYYY') as created,
      to_char(t.updated, 'dd/mm/YYYY') as updated,
      coalesce(tt.description, t.description, '') as description,
      coalesce(tt.help, t.help, '') as help,
      t.seqno,
      t.tablevel
    from ad_tab t
    left join ad_tab_trl tt on tt.ad_language = $1 and tt.ad_tab_id = t.ad_tab_id and tt.istranslated = 'Y'
    join ad_window w on w.ad_window_id = t.ad_window_id
    where t.isactive = 'Y' and w.isactive = 'Y'
    order by t.ad_window_id, t.seqno, t.ad_tab_id
  `;
  const fieldSql = `
    select
      t.ad_tab_id,
      coalesce(ft.name, f.name) as name,
      coalesce(ft.description, f.description, '') as description,
      coalesce(ft.help, f.help, '') as help,
      tbl.tablename,
      c.columnname,
      coalesce(uc.data_type, '') ||
        case
          when uc.data_type in ('character varying', 'character') then '(' || uc.character_maximum_length || ')'
          when uc.data_type = 'numeric' and uc.numeric_precision is not null then '(' || uc.numeric_precision ||
            case when uc.numeric_scale = 0 then '' else ',' || uc.numeric_scale end || ')'
          else ''
        end as dbtype,
      coalesce(r.name, '') as reference_name
    from ad_field f
    join ad_tab t on t.ad_tab_id = f.ad_tab_id
    join ad_table tbl on tbl.ad_table_id = t.ad_table_id
    join ad_column c on c.ad_column_id = f.ad_column_id
    left join ad_reference r on r.ad_reference_id = c.ad_reference_id
    left join ad_field_trl ft on ft.ad_language = $1 and ft.ad_field_id = f.ad_field_id and ft.istranslated = 'Y'
    left join information_schema.columns uc
      on lower(uc.table_schema) = lower($2)
      and lower(uc.table_name) = lower(tbl.tablename)
      and lower(uc.column_name) = lower(c.columnname)
    where f.isactive = 'Y' and f.isdisplayed = 'Y' and t.isactive = 'Y'
    order by t.ad_tab_id, f.seqno, f.ad_field_id
  `;

  const windowResult = await client.query(windowSql, [config.language, adLanguage]);
  const tabResult = await client.query(tabSql, [config.language]);
  const fieldResult = await client.query(fieldSql, [config.language, schema]);

  const fieldsByTab = new Map<number, WindowField[]>();
  for (const row of fieldResult.rows) {
    const tabId = Number(row.ad_tab_id);
    const fields = fieldsByTab.get(tabId) ?? [];
    fields.push({
      name: string(row.name),
      description: string(row.description),
      help: string(row.help),
      tableName: string(row.tablename),
      columnName: string(row.columnname),
      dbType: string(row.dbtype),
      referenceName: string(row.reference_name)
    });
    fieldsByTab.set(tabId, fields);
  }

  const tabsByWindow = new Map<number, WindowTab[]>();
  for (const row of tabResult.rows) {
    const windowId = Number(row.ad_window_id);
    const tabs = tabsByWindow.get(windowId) ?? [];
    tabs.push({
      id: Number(row.ad_tab_id),
      name: string(row.name),
      created: string(row.created),
      updated: string(row.updated),
      description: string(row.description),
      help: string(row.help),
      seqNo: Number(row.seqno),
      tabLevel: Number(row.tablevel),
      fields: fieldsByTab.get(Number(row.ad_tab_id)) ?? []
    });
    tabsByWindow.set(windowId, tabs);
  }

  return groupPagesByObject(windowResult.rows).map((page) => ({
    ...page,
    tabs: tabsByWindow.get(page.id) ?? []
  }));
}

async function fetchParameters(client: pg.Client, config: ManualConfig): Promise<Map<number, ProcessParameter[]>> {
  const sql = `
    select
      pp.ad_process_id,
      coalesce(pt.name, pp.name) as name,
      coalesce(pt.description, pp.description, '') as description,
      coalesce(pt.help, pp.help, '') as help,
      coalesce(pp.columnname, '') as columnname,
      coalesce(r.name, '') as reference_name
    from ad_process_para pp
    left join ad_process_para_trl pt on pt.ad_language = $1 and pt.ad_process_para_id = pp.ad_process_para_id and pt.istranslated = 'Y'
    left join ad_reference r on r.ad_reference_id = pp.ad_reference_id
    where pp.isactive = 'Y'
    order by pp.ad_process_id, pp.seqno, pp.ad_process_para_id
  `;
  const result = await client.query(sql, [config.language]);
  const byProcess = new Map<number, ProcessParameter[]>();
  for (const row of result.rows) {
    const processId = Number(row.ad_process_id);
    const params = byProcess.get(processId) ?? [];
    params.push({
      name: string(row.name),
      description: string(row.description),
      help: string(row.help),
      columnName: string(row.columnname),
      referenceName: string(row.reference_name)
    });
    byProcess.set(processId, params);
  }
  return byProcess;
}

async function fetchWorkflowNodes(client: pg.Client, config: ManualConfig): Promise<Map<number, WorkflowNode[]>> {
  const sql = `
    with recursive nodeswf(ad_workflow_id, ad_wf_node_id, ad_wf_next_id, depth, path) as (
      select w.ad_workflow_id, w.ad_wf_node_id, wnn.ad_wf_next_id, 1, array[w.ad_wf_node_id::bigint]
      from ad_workflow w
      left join ad_wf_nodenext wnn on wnn.ad_wf_node_id = w.ad_wf_node_id and wnn.isactive = 'Y'
      where w.isactive = 'Y'
      union all
      select wn.ad_workflow_id, wn.ad_wf_node_id, wnn.ad_wf_next_id, nodeswf.depth + 1, nodeswf.path || wn.ad_wf_node_id::bigint
      from ad_wf_node wn
      join nodeswf on nodeswf.ad_wf_next_id = wn.ad_wf_node_id
      left join ad_wf_nodenext wnn on wnn.ad_wf_node_id = wn.ad_wf_node_id and wnn.isactive = 'Y'
      where wn.ad_wf_node_id::bigint <> all(nodeswf.path) and nodeswf.depth < 100
    ),
    shallowest as (
      select distinct on (n.ad_workflow_id, n.ad_wf_node_id)
        n.ad_workflow_id,
        n.ad_wf_node_id,
        coalesce(nt.name, n.name, '') as name,
        coalesce(nt.description, n.description, '') as description,
        coalesce(nt.help, n.help, '') as help,
        coalesce(rl.name, '') as action_name,
        coalesce(w.name, p.name, f.name, t.name, n.name, '') as zoom_name,
        tr.depth
      from nodeswf tr
      join ad_wf_node n on n.ad_wf_node_id = tr.ad_wf_node_id
      left join ad_wf_node_trl nt on nt.ad_language = $1 and nt.ad_wf_node_id = n.ad_wf_node_id and nt.istranslated = 'Y'
      left join ad_ref_list rl on rl.ad_reference_id = 302 and rl.value = n.action
      left join ad_window w on w.ad_window_id = n.ad_window_id
      left join ad_process p on p.ad_process_id = n.ad_process_id
      left join ad_form f on f.ad_form_id = n.ad_form_id
      left join ad_task t on t.ad_task_id = n.ad_task_id
      where n.isactive = 'Y'
      order by n.ad_workflow_id, n.ad_wf_node_id, tr.depth
    )
    select ad_workflow_id, name, description, help, action_name, zoom_name
    from shallowest
    order by ad_workflow_id, depth, ad_wf_node_id
  `;
  const result = await client.query(sql, [config.language]);
  const byWorkflow = new Map<number, WorkflowNode[]>();
  for (const row of result.rows) {
    const workflowId = Number(row.ad_workflow_id);
    const nodes = byWorkflow.get(workflowId) ?? [];
    nodes.push({
      name: string(row.name),
      description: string(row.description),
      help: string(row.help),
      actionName: string(row.action_name),
      zoomName: string(row.zoom_name)
    });
    byWorkflow.set(workflowId, nodes);
  }
  return byWorkflow;
}

function groupPagesByObject(rows: Array<Record<string, unknown>>): ManualPage[] {
  const pages = new Map<string, ManualPage>();
  for (const row of rows) {
    const rawType = string(row.type);
    if (!isDocumentedType(rawType)) {
      throw new Error(`Unexpected page type from query: ${rawType}`);
    }
    const type = rawType;
    const id = Number(row.id);
    const key = `${type}:${id}`;
    const name = string(row.name);
    const screenshotName = string(row.screenshot_name) || name;

    const existing = pages.get(key);
    if (existing) {
      if (screenshotName && !existing.screenshotNames.includes(screenshotName)) {
        existing.screenshotNames.push(screenshotName);
      }
      continue;
    }

    pages.set(key, {
      type,
      id,
      name,
      technicalName: string(row.technical_name) || name,
      screenshotNames: screenshotName ? [screenshotName] : [],
      created: string(row.created),
      updated: string(row.updated),
      description: string(row.description),
      help: string(row.help),
      className: optionalString(row.classname)
    });
  }
  return [...pages.values()];
}

function string(value: unknown): string {
  return value == null ? "" : String(value);
}

function optionalString(value: unknown): string | undefined {
  const text = string(value);
  return text ? text : undefined;
}

function numberOrNull(value: unknown): number | null {
  return value == null ? null : Number(value);
}
