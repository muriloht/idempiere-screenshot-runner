import type { CatalogItemType } from "../types.js";

export interface ManualLabels {
  typeWindow: string;
  typeProcess: string;
  typeReport: string;
  typeForm: string;
  typeWorkflow: string;
  typeTask: string;
  typeInfo: string;
  typeWindowsPlural: string;
  typeProcessesPlural: string;
  typeReportsPlural: string;
  typeFormsPlural: string;
  typeWorkflowsPlural: string;
  typeTasksPlural: string;
  typeInfosPlural: string;
  name: string;
  description: string;
  help: string;
  class: string;
  created: string;
  updated: string;
  tab: string;
  tabLevel: string;
  table: string;
  fields: string;
  parameters: string;
  type: string;
  zoom: string;
  technicalData: string;
  item: string;
  details: string;
  processParametersHeading: string;
  reportParametersHeading: string;
  workflowFieldsHeading: string;
}

export type PartialManualLabels = Partial<ManualLabels>;

const enUS: ManualLabels = {
  typeWindow: "Window",
  typeProcess: "Process",
  typeReport: "Report",
  typeForm: "Form",
  typeWorkflow: "Workflow",
  typeTask: "Task",
  typeInfo: "Info Window",
  typeWindowsPlural: "Windows",
  typeProcessesPlural: "Processes",
  typeReportsPlural: "Reports",
  typeFormsPlural: "Forms",
  typeWorkflowsPlural: "Workflows",
  typeTasksPlural: "Tasks",
  typeInfosPlural: "Info Windows",
  name: "Name",
  description: "Description",
  help: "Help",
  class: "Class",
  created: "Created",
  updated: "Updated",
  tab: "Tab",
  tabLevel: "Tab Level",
  table: "Table",
  fields: "Fields",
  parameters: "Parameters",
  type: "Type",
  zoom: "Zoom",
  technicalData: "Technical Data",
  item: "Item",
  details: "Details",
  processParametersHeading: "Table: Process Parameters",
  reportParametersHeading: "Table: Report Parameters",
  workflowFieldsHeading: "Table: Fields"
};

const ptBR: ManualLabels = {
  typeWindow: "Janela",
  typeProcess: "Processo",
  typeReport: "Relatório",
  typeForm: "Formulário",
  typeWorkflow: "Fluxo de Trabalho",
  typeTask: "Tarefa",
  typeInfo: "Info Window",
  typeWindowsPlural: "Janelas",
  typeProcessesPlural: "Processos",
  typeReportsPlural: "Relatórios",
  typeFormsPlural: "Formulários",
  typeWorkflowsPlural: "Fluxos de Trabalho",
  typeTasksPlural: "Tarefas",
  typeInfosPlural: "Info Windows",
  name: "Nome",
  description: "Descrição",
  help: "Ajuda",
  class: "Classe",
  created: "Criado em",
  updated: "Atualizado em",
  tab: "Aba",
  tabLevel: "Nível da Aba",
  table: "Tabela",
  fields: "Campos",
  parameters: "Parâmetros",
  type: "Tipo",
  zoom: "Zoom",
  technicalData: "Dados Técnicos",
  item: "Item",
  details: "Detalhes",
  processParametersHeading: "Tabela: Parâmetros do Processo",
  reportParametersHeading: "Tabela: Parâmetros do Relatório",
  workflowFieldsHeading: "Tabela: Campos"
};

const esCO: ManualLabels = {
  typeWindow: "Ventana",
  typeProcess: "Proceso",
  typeReport: "Reporte",
  typeForm: "Formulario",
  typeWorkflow: "Flujo de Trabajo",
  typeTask: "Tarea",
  typeInfo: "Ventana de Información",
  typeWindowsPlural: "Ventanas",
  typeProcessesPlural: "Procesos",
  typeReportsPlural: "Reportes",
  typeFormsPlural: "Formularios",
  typeWorkflowsPlural: "Flujos de Trabajo",
  typeTasksPlural: "Tareas",
  typeInfosPlural: "Ventanas de Información",
  name: "Nombre",
  description: "Descripción",
  help: "Ayuda",
  class: "Clase",
  created: "Creado el",
  updated: "Actualizado el",
  tab: "Pestaña",
  tabLevel: "Nivel de Pestaña",
  table: "Tabla",
  fields: "Campos",
  parameters: "Parámetros",
  type: "Tipo",
  zoom: "Zoom",
  technicalData: "Datos Técnicos",
  item: "Ítem",
  details: "Detalles",
  processParametersHeading: "Tabla: Parámetros del Proceso",
  reportParametersHeading: "Tabla: Parámetros del Reporte",
  workflowFieldsHeading: "Tabla: Campos"
};

const builtins: Record<string, ManualLabels> = {
  en_US: enUS,
  pt_BR: ptBR,
  es_CO: esCO
};

export const TYPE_LABEL_KEYS: Record<CatalogItemType, keyof ManualLabels> = {
  Window: "typeWindow",
  Process: "typeProcess",
  Report: "typeReport",
  Form: "typeForm",
  Workflow: "typeWorkflow",
  Task: "typeTask",
  Info: "typeInfo"
};

export const TYPE_PLURAL_LABEL_KEYS: Record<CatalogItemType, keyof ManualLabels> = {
  Window: "typeWindowsPlural",
  Process: "typeProcessesPlural",
  Report: "typeReportsPlural",
  Form: "typeFormsPlural",
  Workflow: "typeWorkflowsPlural",
  Task: "typeTasksPlural",
  Info: "typeInfosPlural"
};

export function resolveManualLabels(
  language: string,
  dictionary: PartialManualLabels,
  override: PartialManualLabels = {}
): ManualLabels {
  const languageDefaults = builtins[language] ?? {};
  const merged: Record<string, string> = { ...enUS };

  for (const [key, value] of Object.entries(languageDefaults)) {
    if (typeof value === "string" && value.length > 0) {
      merged[key] = value;
    }
  }
  for (const [key, value] of Object.entries(dictionary)) {
    if (typeof value === "string" && value.length > 0) {
      merged[key] = value;
    }
  }
  for (const [key, value] of Object.entries(override)) {
    if (typeof value === "string" && value.length > 0) {
      merged[key] = value;
    }
  }

  return merged as unknown as ManualLabels;
}
