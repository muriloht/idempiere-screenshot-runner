import type { CatalogItemType } from "../types.js";

export interface ManualPage {
  type: CatalogItemType;
  id: number;
  name: string;
  technicalName: string;
  screenshotNames: string[];
  created: string;
  updated: string;
  description: string;
  help: string;
  className?: string;
  tabs?: WindowTab[];
  parameters?: ProcessParameter[];
  nodes?: WorkflowNode[];
}

export interface WindowTab {
  id: number;
  name: string;
  created: string;
  updated: string;
  description: string;
  help: string;
  seqNo: number;
  tabLevel: number;
  fields: WindowField[];
}

export interface WindowField {
  name: string;
  description: string;
  help: string;
  tableName: string;
  columnName: string;
  dbType: string;
  referenceName: string;
}

export interface ProcessParameter {
  name: string;
  description: string;
  help: string;
  columnName: string;
  referenceName: string;
}

export interface WorkflowNode {
  name: string;
  description: string;
  help: string;
  actionName: string;
  zoomName: string;
}

export interface ManualIndexItem {
  depth: number;
  isSummary: boolean;
  name: string;
  technicalName: string;
  type: string;
  technical: string;
  sourceId: number | null;
}
