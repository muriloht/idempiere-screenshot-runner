import { normalizeFileName } from "../catalog/normalize-name.js";
import type { CatalogItemType, ManualConfig } from "../types.js";
import { isDocumentedType } from "./categories.js";
import type { ManualLabels } from "./labels.js";
import { TYPE_LABEL_KEYS } from "./labels.js";
import type { ManualIndexItem, ManualPage, ProcessParameter, WindowField, WorkflowNode } from "./model.js";

export function manualFileName(page: Pick<ManualPage, "type" | "id" | "name">, version: string): string {
  return `${normalizeFileName(page.name)}_${page.type}_ID-${page.id}_v${normalizeFileName(version)}.md`;
}

export function manualImageFileName(page: Pick<ManualPage, "type" | "name">, config: ManualConfig, version: string): string {
  return `${normalizeFileName(page.name)}-${page.type}_${normalizeFileName(config.productName)}_v${normalizeFileName(version)}.png`;
}

export function renderManualPage(page: ManualPage, config: ManualConfig, labels: ManualLabels, version: string): string {
  const image = `${config.publicImageBase.replace(/\/$/, "")}/${manualImageFileName(page, config, version)}`;
  const typeLabel = labels[TYPE_LABEL_KEYS[page.type]];
  const lines = [
    `# ${typeLabel}: ${html(page.name)}`,
    "",
    `**[ ${labels.created}:** ${page.created} - **${labels.updated}:** ${page.updated} **]**  `,
    `**${labels.description}:** ${html(page.description)}  `,
    `**${labels.help}:** ${html(page.help)}${page.className ? "  " : ""}`
  ];

  if (page.className) {
    if (config.javadocBaseUrl) {
      const javadocBase = config.javadocBaseUrl.replace(/\/$/, "");
      lines.push(`**${labels.class}:** [${html(page.className)}](${javadocBase}/${page.className.replace(/\./g, "/")}.html)`);
    } else {
      lines.push(`**${labels.class}:** \`${html(page.className)}\``);
    }
  }

  lines.push("", `![](${image})`, "");

  if (page.type === "Window") {
    lines.push(...renderWindowTabs(page, config, labels));
  } else if ((page.type === "Process" || page.type === "Report") && page.parameters && page.parameters.length > 0) {
    lines.push(page.type === "Report" ? labels.reportParametersHeading : labels.processParametersHeading);
    lines.push(...renderParameterTable(page.parameters, labels), "");
  } else if (page.type === "Workflow") {
    lines.push(labels.workflowFieldsHeading, "");
    lines.push(...renderWorkflowTable(page.nodes ?? [], labels), "");
  }

  return `${lines.join("\n").replace(/\n{4,}/g, "\n\n\n")}\n`;
}

export function renderIndex(items: ManualIndexItem[], productName: string, labels: ManualLabels, version: string): string {
  const lines = [`# ${productName}`, ""];
  let tableOpen = false;

  for (const item of items) {
    const level = item.depth + 1;
    if (item.isSummary) {
      if (tableOpen) {
        lines.push("");
        tableOpen = false;
      }
      if (level === 2) {
        lines.push("");
      }
      const marker = level < 5 ? "#".repeat(level) : "";
      lines.push(`${marker} ${html(item.name)}`.trim(), "");
      continue;
    }

    if (!item.sourceId || !isDocumentedType(item.type)) {
      continue;
    }

    if (!tableOpen) {
      lines.push(`| **${labels.item}** | **${labels.type}** | **${labels.details}** |`);
      lines.push("|---|---|---|");
      tableOpen = true;
    }

    const action = item.type.toLowerCase();
    const file = `${item.encodedName}_${item.type}_ID-${item.sourceId}_v${normalizeFileName(version)}.md`;
    const typeLabel = labels[TYPE_LABEL_KEYS[item.type as CatalogItemType]] ?? item.type;
    lines.push(`| [${cell(item.name)}](./${action}/${file}) | ${typeLabel} | <small><br/> ${cell(item.technical)} <br/></small> |<br/>`);
  }

  lines.push("");
  return `${lines.join("\n")}\n`;
}

function renderWindowTabs(page: ManualPage, config: ManualConfig, labels: ManualLabels): string[] {
  const lines: string[] = [];
  for (const tab of page.tabs ?? []) {
    lines.push(`### ${labels.tab}: ${html(tab.name)}`, "");
    lines.push(`**[ ${labels.created}:** ${tab.created} - **${labels.updated}:** ${tab.updated} **]**   `);
    lines.push(`**${labels.description}:** ${html(tab.description)}  `);
    lines.push(`**${labels.help}:** ${html(tab.help)}  `);
    lines.push(`**${labels.tabLevel}:** ${tab.tabLevel}`, "");
    lines.push(`${labels.table} ${tab.seqNo}: ${html(tab.name)} - ${labels.fields}`, "");
    lines.push(...renderFieldTable(tab.fields, config, labels), "");
  }
  return lines;
}

function renderFieldTable(fields: WindowField[], config: ManualConfig, labels: ManualLabels): string[] {
  const lines = [
    `| **${labels.name}** | **${labels.description}** | **${labels.help}** | **${labels.technicalData}** |`,
    "|----------|---------------|-----------|--------------------|"
  ];

  const schemaspyBase = config.schemaspyBaseUrl?.replace(/\/$/, "");
  for (const field of fields) {
    const table = field.tableName.toLowerCase();
    const tableRef = table ? (schemaspyBase ? `[${table}](${schemaspyBase}/${table}.html)` : table) : "";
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
    "|----------|---------------|-----------|--------------------|"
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
    "|----------|---------------|-----------|----------|----------|"
  ];
  for (const node of nodes) {
    lines.push(
      `| ${cell(node.name)} | ${cell(node.description)} | ${cell(node.help)} | ${cell(node.actionName)} | ${cell(node.zoomName)} |`
    );
  }
  return lines;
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
