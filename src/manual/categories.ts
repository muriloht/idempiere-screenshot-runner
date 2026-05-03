import type { CatalogItemType } from "../types.js";

export const MANUAL_DIRS: Record<CatalogItemType, string> = {
  Form: "form",
  Info: "info",
  Process: "process",
  Report: "report",
  Task: "task",
  Window: "window",
  Workflow: "workflow"
};

export const MANUAL_TYPE_ORDER: CatalogItemType[] = [
  "Form",
  "Info",
  "Process",
  "Report",
  "Task",
  "Window",
  "Workflow"
];

const documentedTypes = new Set<string>(MANUAL_TYPE_ORDER);

export function isDocumentedType(type: string): type is CatalogItemType {
  return documentedTypes.has(type);
}
