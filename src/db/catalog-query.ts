import type pg from "pg";
import type { CatalogItem, CatalogItemType, RunnerConfig } from "../types.js";

interface CatalogRow {
  id: string;
  type: CatalogItemType;
  name: string;
  search_name: string;
  access_level: string | null;
  login_mode: "standard" | "system";
  action: string | null;
  menu_id: number | null;
  source_id: number | null;
}

const actionTypeSql = `
  case m.action
    when 'W' then 'Window'
    when 'P' then 'Process'
    when 'R' then 'Report'
    when 'X' then 'Form'
    when 'F' then 'Workflow'
    when 'T' then 'Task'
    when 'I' then 'Info'
    else null
  end
`;

export async function fetchCatalog(client: pg.Client, config: RunnerConfig): Promise<CatalogItem[]> {
  const rows = await fetchMenuCatalog(client, config);
  const all = rows.filter((item) => config.filters.includeTypes.includes(item.type));
  return config.filters.menuLimit > 0 ? all.slice(0, config.filters.menuLimit) : all;
}

async function fetchMenuCatalog(client: pg.Client, config: RunnerConfig): Promise<CatalogItem[]> {
  const sql = `
    select
      concat(${actionTypeSql}, ':', m.ad_menu_id::text) as id,
      ${actionTypeSql} as type,
      coalesce(mt.name, m.name) as name,
      coalesce(mt.name, m.name) as search_name,
      case m.action
        when 'W' then wt.accesslevel
        when 'P' then p.accesslevel
        when 'R' then p.accesslevel
        when 'X' then f.accesslevel
        when 'F' then wf.accesslevel
        when 'T' then task.accesslevel
        when 'I' then iwtbl.accesslevel
        else null
      end as access_level,
      case
        when case m.action
          when 'W' then wt.accesslevel
          when 'P' then p.accesslevel
          when 'R' then p.accesslevel
          when 'X' then f.accesslevel
          when 'F' then wf.accesslevel
          when 'T' then task.accesslevel
          when 'I' then iwtbl.accesslevel
          else null
        end = '4' then 'system'
        else 'standard'
      end as login_mode,
      m.action,
      m.ad_menu_id as menu_id,
      case m.action
        when 'W' then m.ad_window_id
        when 'P' then m.ad_process_id
        when 'R' then m.ad_process_id
        when 'X' then m.ad_form_id
        when 'F' then m.ad_workflow_id
        when 'T' then m.ad_task_id
        when 'I' then m.ad_infowindow_id
        else null
      end as source_id
    from ad_menu m
    left join ad_menu_trl mt
      on mt.ad_menu_id = m.ad_menu_id
     and mt.ad_language = $1
     and mt.istranslated = 'Y'
    left join lateral (
      select t.ad_table_id
      from ad_tab t
      where t.ad_window_id = m.ad_window_id
        and t.isactive = 'Y'
        and t.tablevel = 0
      order by t.seqno, t.ad_tab_id
      limit 1
    ) first_tab on m.action = 'W'
    left join ad_table wt on wt.ad_table_id = first_tab.ad_table_id
    left join ad_process p on p.ad_process_id = m.ad_process_id and m.action in ('P', 'R')
    left join ad_form f on f.ad_form_id = m.ad_form_id and m.action = 'X'
    left join ad_workflow wf on wf.ad_workflow_id = m.ad_workflow_id and m.action = 'F'
    left join ad_task task on task.ad_task_id = m.ad_task_id and m.action = 'T'
    left join ad_infowindow iw on iw.ad_infowindow_id = m.ad_infowindow_id and m.action = 'I'
    left join ad_table iwtbl on iwtbl.ad_table_id = iw.ad_table_id
    where m.isactive = 'Y'
      and m.action in ('W', 'P', 'R', 'X', 'F', 'T', 'I')
    order by m.action, coalesce(mt.name, m.name), m.ad_menu_id
  `;

  const result = await client.query<CatalogRow>(sql, [config.adLanguage]);
  return result.rows.map(toCatalogItem);
}

function toCatalogItem(row: CatalogRow): CatalogItem {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    searchName: row.search_name,
    accessLevel: row.access_level ?? undefined,
    loginMode: row.login_mode,
    action: row.action ?? undefined,
    menuId: row.menu_id ?? undefined,
    sourceId: row.source_id ?? undefined
  };
}
