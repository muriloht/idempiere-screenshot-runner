import type { CatalogItemType } from "../types.js";

export interface ManualPage {
  type: CatalogItemType;
  id: number;
  name: string;
  created: string;
  updated: string;
  description: string;
  help: string;
  className?: string;
  procedureName?: string;
  fromClause?: string;
  osCommand?: string;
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
  seqNo: number;
}

export interface ProcessParameter {
  name: string;
  description: string;
  help: string;
  columnName: string;
  referenceName: string;
  seqNo: number;
}

export interface WorkflowNode {
  name: string;
  description: string;
  help: string;
  actionName: string;
  zoomName: string;
  depth: number;
}

export interface ManualIndexItem {
  id: number | null;
  parentId: number | null;
  depth: number;
  seqNo: number;
  isSummary: boolean;
  name: string;
  typeCode: string;
  type: string;
  technical: string;
  sourceId: number | null;
  encodedName: string;
}
