import { normalizeFileName } from "../catalog/normalize-name.js";
import type { ManualConfig } from "../types.js";
import type { ManualIndexItem, ManualPage, ProcessParameter, WindowField, WorkflowNode } from "./model.js";

const titles = {
  Window: "Janela",
  Process: "Processo",
  Report: "Relatorio",
  Form: "Formulario",
  Workflow: "Fluxo de Trabalho",
  Task: "Tarefa",
  Info: "Info Window"
} as const;

const dirs = {
  Window: "window",
  Process: "process",
  Report: "report",
  Form: "form",
  Workflow: "workflow",
  Task: "task",
  Info: "info"
} as const;

export function manualDir(type: ManualPage["type"]): string {
  return dirs[type];
}

export function manualFileName(page: Pick<ManualPage, "type" | "id" | "name">, version: string): string {
  return `${normalizeFileName(page.name)}_${page.type}_ID-${page.id}_v${normalizeFileName(version)}.md`;
}

export function manualImageFileName(page: Pick<ManualPage, "type" | "name">, config: ManualConfig, version: string): string {
  return `${normalizeFileName(page.name)}-${page.type}_${normalizeFileName(config.productName)}_v${normalizeFileName(version)}.png`;
}

export function renderManualPage(page: ManualPage, config: ManualConfig, version: string): string {
  const image = `${config.publicImageBase.replace(/\/$/, "")}/${manualImageFileName(page, config, version)}`;
  const lines = [
    `# ${titles[page.type]}: ${page.name}`,
    "",
    `**[ Criado em:** ${page.created} - **Atualizado em:** ${page.updated} **]**  `,
    `**Descricao:** ${html(page.description)}  `,
    `**Ajuda:** ${html(page.help)}${page.className ? "  " : ""}`
  ];

  if (page.className) {
    lines.push(`**Classe:** [${page.className}](${config.javadocBaseUrl.replace(/\/$/, "")}/${page.className.replace(/\./g, "/")}.html)`);
  }

  lines.push("", `![](${image})`, "");

  if (page.type === "Window") {
    lines.push(...renderWindowTabs(page, config));
  } else if ((page.type === "Process" || page.type === "Report") && page.parameters && page.parameters.length > 0) {
    lines.push(`Tabela: Parametros do ${page.type === "Report" ? "Relatorio" : "Processo"}`);
    lines.push(...renderParameterTable(page.parameters), "");
  } else if (page.type === "Workflow") {
    lines.push("Tabela: Campos", "");
    lines.push(...renderWorkflowTable(page.nodes ?? []), "");
  }

  return `${lines.join("\n").replace(/\n{4,}/g, "\n\n\n")}\n`;
}

export function renderIndex(items: ManualIndexItem[], productName: string, version: string): string {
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
      lines.push(`${marker} ${item.name}`.trim(), "");
      continue;
    }

    if (!item.sourceId || !isDocumentedType(item.type)) {
      continue;
    }

    if (!tableOpen) {
      lines.push("| **Item** | **Tipo** | **Detalhes** |");
      lines.push("|---|---|---|");
      tableOpen = true;
    }

    const action = item.type.toLowerCase();
    const file = `${item.encodedName}_${item.type}_ID-${item.sourceId}_v${normalizeFileName(version)}.md`;
    lines.push(`| [${escapeCell(item.name)}](./${action}/${file}) | ${item.type} | <small><br/> ${item.technical} <br/></small> |<br/>`);
  }

  lines.push("");
  return `${lines.join("\n")}\n`;
}

function renderWindowTabs(page: ManualPage, config: ManualConfig): string[] {
  const lines: string[] = [];
  for (const tab of page.tabs ?? []) {
    lines.push(`### Aba: ${tab.name}`, "");
    lines.push(`**[ Criado em:** ${tab.created} - **Atualizado em:** ${tab.updated} **]**   `);
    lines.push(`**Descricao:** ${html(tab.description)}  `);
    lines.push(`**Ajuda:** ${html(tab.help)}  `);
    lines.push(`**Nivel da Aba:** ${tab.tabLevel}`, "");
    lines.push(`Tabela ${tab.seqNo}: ${tab.name} - Campos`, "");
    lines.push(...renderFieldTable(tab.fields, config), "");
  }
  return lines;
}

function renderFieldTable(fields: WindowField[], config: ManualConfig): string[] {
  const lines = [
    "| **Nome** | **Descricao** | **Ajuda** | **Dados Tecnicos** |",
    "|----------|---------------|-----------|--------------------|"
  ];

  for (const field of fields) {
    const table = field.tableName.toLowerCase();
    const link = table ? `[${table}](${config.schemaspyBaseUrl.replace(/\/$/, "")}/${table}.html)` : "";
    lines.push(
      `| ${escapeCell(field.name)} | ${escapeCell(html(field.description))} | ${escapeCell(html(field.help))} | ${link}.${escapeCell(field.columnName)}<small> ${escapeCell(field.dbType)} <br/> ${escapeCell(field.referenceName)}</small> |`
    );
  }

  return lines;
}

function renderParameterTable(parameters: ProcessParameter[]): string[] {
  const lines = [
    "| **Nome** | **Descricao** | **Ajuda** | **Dados Tecnicos** |",
    "|----------|---------------|-----------|--------------------|"
  ];
  for (const parameter of parameters) {
    lines.push(
      `| ${escapeCell(parameter.name)} | ${escapeCell(html(parameter.description))} | ${escapeCell(html(parameter.help))} | ${escapeCell(parameter.columnName)}<br/>${escapeCell(parameter.referenceName)} |`
    );
  }
  return lines;
}

function renderWorkflowTable(nodes: WorkflowNode[]): string[] {
  const lines = [
    "| **Nome** | **Descricao** | **Ajuda** | **Tipo** | **Zoom** |",
    "|----------|---------------|-----------|----------|----------|"
  ];
  for (const node of nodes) {
    lines.push(
      `| ${escapeCell(node.name)} | ${escapeCell(html(node.description))} | ${escapeCell(html(node.help))} | ${escapeCell(node.actionName)} | ${escapeCell(node.zoomName)} |`
    );
  }
  return lines;
}

function html(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br/>");
}

function isDocumentedType(type: string): boolean {
  return ["Window", "Process", "Report", "Form", "Workflow", "Task", "Info"].includes(type);
}
