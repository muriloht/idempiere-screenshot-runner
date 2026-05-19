import { slugify } from "../catalog/normalize-name.js";
import type { CatalogItemType, ManualConfig } from "../types.js";
import { isDocumentedType } from "./categories.js";
import type { ManualLabels } from "./labels.js";
import { TYPE_LABEL_KEYS } from "./labels.js";
import type { ManualIndexItem, ManualPage, ProcessParameter, WindowField, WindowTab, WorkflowNode } from "./model.js";

export function manualPageSlug(page: Pick<ManualPage, "technicalName">): string {
  return slugify(page.technicalName);
}

export function manualFileName(page: Pick<ManualPage, "technicalName">): string {
  return `${manualPageSlug(page)}.mdx`;
}

export function manualImageFileName(page: Pick<ManualPage, "technicalName">): string {
  return `${manualPageSlug(page)}.png`;
}

export function manualImageRelativePath(page: Pick<ManualPage, "technicalName">): string {
  return `./img/${manualImageFileName(page)}`;
}

export function manualImageFsPath(page: Pick<ManualPage, "type" | "technicalName">): string {
  return `${page.type.toLowerCase()}/img/${manualImageFileName(page)}`;
}

export function renderManualPage(page: ManualPage, config: ManualConfig, labels: ManualLabels): string {
  const typeLabel = labels[TYPE_LABEL_KEYS[page.type]];
  const image = manualImageRelativePath(page);
  const lines: string[] = [];

  lines.push(...frontMatter(page, typeLabel));
  lines.push("");
  lines.push(`# ${html(page.name)}`, "");
  lines.push(...metaRow(page, typeLabel));
  lines.push("", `![${html(page.name)}](${image})`, "");

  if (page.description) {
    lines.push(`**${labels.description}:** ${html(page.description)}`, "");
  }

  if (page.help) {
    lines.push(`**${labels.help}:** ${html(page.help)}`, "");
  }

  if (page.className) {
    lines.push(classLine(page.className, labels.class, config.javadocBaseUrl), "");
  }

  if (page.type === "Window") {
    lines.push(...renderWindowTabsBlock(page, config, labels));
  } else if ((page.type === "Process" || page.type === "Report") && page.parameters && page.parameters.length > 0) {
    const heading = page.type === "Report" ? labels.reportParametersHeading : labels.processParametersHeading;
    lines.push(`## ${heading}`, "");
    lines.push(...renderParameterTable(page.parameters, labels), "");
  } else if (page.type === "Workflow") {
    lines.push(`## ${labels.workflowFieldsHeading}`, "");
    lines.push(...renderWorkflowTable(page.nodes ?? [], labels), "");
  }

  return `${lines.join("\n").replace(/\n{4,}/g, "\n\n\n")}\n`;
}

export function renderIndex(items: ManualIndexItem[], productName: string, labels: ManualLabels): string {
  const lines: string[] = [
    "---",
    `title: ${yamlScalar(productName)}`,
    `sidebar_label: ${yamlScalar(productName)}`,
    "---",
    "",
    `# ${html(productName)}`,
    ""
  ];

  const typeLabels = buildTypeLabels(labels);
  let buffer: ManualIndexItem[] = [];

  const flush = () => {
    if (buffer.length === 0) {
      return;
    }
    for (const item of buffer) {
      lines.push(renderIndexEntry(item, typeLabels));
    }
    lines.push("");
    buffer = [];
  };

  for (const item of items) {
    const level = item.depth + 2;

    if (item.isSummary) {
      flush();
      const marker = level <= 6 ? "#".repeat(level) : "######";
      lines.push(`${marker} ${html(item.name)}`.trim(), "");
      continue;
    }

    if (!item.sourceId || !isDocumentedType(item.type)) {
      continue;
    }

    buffer.push(item);
  }
  flush();

  return `${lines.join("\n")}\n`;
}

function frontMatter(page: ManualPage, typeLabel: string): string[] {
  const lines = [
    "---",
    `title: ${yamlScalar(page.name)}`,
    `sidebar_label: ${yamlScalar(page.name)}`
  ];
  const description = compactWhitespace(page.description).slice(0, 160);
  if (description) {
    lines.push(`description: ${yamlScalar(description)}`);
  }
  lines.push(`tags: [${yamlScalar(typeLabel)}]`);
  lines.push("---");
  return lines;
}

function metaRow(page: ManualPage, typeLabel: string): string[] {
  const badges = [
    badge("primary", typeLabel),
    badge("secondary", `ID ${page.id}`)
  ].join(" ");
  const dates = (page.created || page.updated)
    ? `*${html(page.created)} → ${html(page.updated)}*`
    : "";
  return dates ? [badges, "", dates] : [badges];
}

function badge(variant: string, text: string): string {
  return `<span className="badge badge--${variant}">${html(text)}</span>`;
}

function classLine(className: string, label: string, javadocBaseUrl: string | undefined): string {
  if (javadocBaseUrl) {
    const javadocBase = javadocBaseUrl.replace(/\/$/, "");
    return `**${label}:** [\`${html(className)}\`](${javadocBase}/${className.replace(/\./g, "/")}.html)`;
  }
  return `**${label}:** \`${html(className)}\``;
}

function renderWindowTabsBlock(page: ManualPage, config: ManualConfig, labels: ManualLabels): string[] {
  const tabs = page.tabs ?? [];
  if (tabs.length === 0) {
    return [];
  }

  const lines: string[] = [];
  for (const tab of tabs) {
    lines.push(...renderWindowTab(tab, config, labels));
  }
  return lines;
}

function renderWindowTab(tab: WindowTab, config: ManualConfig, labels: ManualLabels): string[] {
  const indent = tab.tabLevel > 0 ? `${"› ".repeat(tab.tabLevel)}` : "";
  const lines: string[] = [`## ${labels.tab}: ${html(`${indent}${tab.name}`)}`, ""];

  const meta = [
    `${labels.tabLevel} ${tab.tabLevel}`,
    `${labels.created} ${tab.created}`,
    `${labels.updated} ${tab.updated}`
  ].join(" · ");
  lines.push(`*${html(meta)}*`, "");

  if (tab.description) {
    lines.push(`**${labels.description}:** ${html(tab.description)}`, "");
  }

  if (tab.help) {
    lines.push(`**${labels.help}:** ${html(tab.help)}`, "");
  }

  if (tab.fields.length > 0) {
    lines.push(...renderFieldTable(tab.fields, config, labels), "");
  }

  return lines;
}

function renderFieldTable(fields: WindowField[], config: ManualConfig, labels: ManualLabels): string[] {
  const lines = [
    `| **${labels.name}** | **${labels.description}** | **${labels.help}** | **${labels.technicalData}** |`,
    "|---|---|---|---|"
  ];

  const schemaspyBase = config.schemaspyBaseUrl?.replace(/\/$/, "");
  for (const field of fields) {
    const tableName = field.tableName;
    const tableRef = tableName
      ? (schemaspyBase ? `[${tableName}](${schemaspyBase}/${tableName.toLowerCase()}.html)` : tableName)
      : "";
    const tablePrefix = tableRef ? `${tableRef}.` : "";
    lines.push(
      `| ${cell(field.name)} | ${cell(field.description)} | ${cell(field.help)} | ${tablePrefix}${cell(field.columnName)}<small> ${cell(field.dbType)} <br/> ${cell(field.referenceName)}</small> |`
    );
  }

  return lines;
}

function renderParameterTable(parameters: ProcessParameter[], labels: ManualLabels): string[] {
  const lines = [
    `| **${labels.name}** | **${labels.description}** | **${labels.help}** | **${labels.technicalData}** |`,
    "|---|---|---|---|"
  ];
  for (const parameter of parameters) {
    lines.push(
      `| ${cell(parameter.name)} | ${cell(parameter.description)} | ${cell(parameter.help)} | ${cell(parameter.columnName)}<br/>${cell(parameter.referenceName)} |`
    );
  }
  return lines;
}

function renderWorkflowTable(nodes: WorkflowNode[], labels: ManualLabels): string[] {
  const lines = [
    `| **${labels.name}** | **${labels.description}** | **${labels.help}** | **${labels.type}** | **${labels.zoom}** |`,
    "|---|---|---|---|---|"
  ];
  for (const node of nodes) {
    lines.push(
      `| ${cell(node.name)} | ${cell(node.description)} | ${cell(node.help)} | ${cell(node.actionName)} | ${cell(node.zoomName)} |`
    );
  }
  return lines;
}

function buildTypeLabels(labels: ManualLabels): Record<CatalogItemType, string> {
  return {
    Window: labels[TYPE_LABEL_KEYS.Window],
    Process: labels[TYPE_LABEL_KEYS.Process],
    Report: labels[TYPE_LABEL_KEYS.Report],
    Form: labels[TYPE_LABEL_KEYS.Form],
    Workflow: labels[TYPE_LABEL_KEYS.Workflow],
    Task: labels[TYPE_LABEL_KEYS.Task],
    Info: labels[TYPE_LABEL_KEYS.Info]
  };
}

function renderIndexEntry(
  item: ManualIndexItem,
  typeLabels: Record<CatalogItemType, string>
): string {
  const type = item.type as CatalogItemType;
  const action = type.toLowerCase();
  const slug = `./${action}/${slugify(item.technicalName)}.mdx`;
  const typeLabel = typeLabels[type] ?? item.type;
  const technical = stripMarkdown(item.technical);
  const trail = technical ? ` · ${html(technical)}` : "";
  return `- **[${html(item.name)}](${slug})** — ${html(typeLabel)}${trail}`;
}

function stripMarkdown(value: string): string {
  return value
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`/g, "")
    .replace(/\n+/g, " · ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function yamlScalar(value: string): string {
  const cleaned = compactWhitespace(value);
  return `'${cleaned.replace(/'/g, "''")}'`;
}

function html(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\{/g, "&#123;")
    .replace(/\}/g, "&#125;");
}

function cell(value: string): string {
  return escapeCell(html(value));
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br/>");
}
