import type { PartialManualLabels } from "./manual/labels.js";

export type CatalogItemType =
  | "Window"
  | "Process"
  | "Report"
  | "Form"
  | "Workflow"
  | "Task"
  | "Info";

export interface CatalogItem {
  id: string;
  type: CatalogItemType;
  name: string;
  searchName: string;
  accessLevel?: string;
  loginMode?: "standard" | "system";
  action?: string;
  menuId?: number;
  sourceId?: number;
}

export interface DbConfig {
  host: string;
  port: number;
  database: string;
  schema: string;
  user: string;
  password: string;
  ssl?: boolean;
}

export interface LoginConfig {
  user: string;
  password: string;
  language: string;
  client: string;
  role: string;
  organization?: string;
  warehouse?: string;
}

export interface BrowserConfig {
  headless: boolean;
  browser: "chromium" | "firefox" | "webkit";
  viewport: {
    width: number;
    height: number;
  };
  timeoutMs: number;
  slowMoMs: number;
  postLoginDelayMs: number;
  concurrency: number;
}

export interface OutputConfig {
  dir: string;
  systemName: string;
  version: string;
}

export interface ManualConfig {
  language: string;
  docsDir: string;
  imagesDir: string;
  publicImageBase: string;
  screenshotDir: string;
  productName: string;
  screenshotSystemName: string;
  clean: boolean;
  menuTreeId: number;
  javadocBaseUrl?: string;
  schemaspyBaseUrl?: string;
  placeholderImage?: string;
  labels?: PartialManualLabels;
}

export interface RunnerConfig {
  url: string;
  adLanguage: string;
  db?: DbConfig;
  login: LoginConfig;
  systemLogin?: LoginConfig;
  browser: BrowserConfig;
  output: OutputConfig;
  manual?: ManualConfig;
  filters: {
    includeTypes: CatalogItemType[];
    menuLimit: number;
  };
}

export interface ScreenshotResult {
  item: CatalogItem;
  ok: boolean;
  file?: string;
  error?: string;
  failureCategory?: string;
  workerId?: string;
  loginMode?: "standard" | "system";
  stage?: string;
  pageState?: PageState;
}

export interface PageState {
  url?: string;
  title?: string;
  selectedTabs?: Array<string | undefined>;
  allTabs?: Array<string | undefined>;
  globalSearch?: string;
  visibleDialogText?: string;
  body?: string;
}
