import { readFile } from "node:fs/promises";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import type { RunnerConfig } from "./types.js";

const catalogItemTypeSchema = z.enum([
  "Window",
  "Process",
  "Report",
  "Form",
  "Workflow",
  "Task",
  "Info"
]);

const manualLabelsSchema = z
  .object({
    typeWindow: z.string(),
    typeProcess: z.string(),
    typeReport: z.string(),
    typeForm: z.string(),
    typeWorkflow: z.string(),
    typeTask: z.string(),
    typeInfo: z.string(),
    typeWindowsPlural: z.string(),
    typeProcessesPlural: z.string(),
    typeReportsPlural: z.string(),
    typeFormsPlural: z.string(),
    typeWorkflowsPlural: z.string(),
    typeTasksPlural: z.string(),
    typeInfosPlural: z.string(),
    name: z.string(),
    description: z.string(),
    help: z.string(),
    class: z.string(),
    created: z.string(),
    updated: z.string(),
    tab: z.string(),
    tabLevel: z.string(),
    table: z.string(),
    fields: z.string(),
    parameters: z.string(),
    type: z.string(),
    zoom: z.string(),
    technicalData: z.string(),
    item: z.string(),
    details: z.string(),
    processParametersHeading: z.string(),
    reportParametersHeading: z.string(),
    workflowFieldsHeading: z.string()
  })
  .partial();

const configSchema = z.object({
  url: z.string().url(),
  adLanguage: z.string().default("en_US"),
  db: z
    .object({
      host: z.string(),
      port: z.number().int().positive().default(5432),
      database: z.string(),
      schema: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/).default("public"),
      user: z.string(),
      password: z.string(),
      ssl: z.boolean().optional()
    })
    .optional(),
  login: z.object({
    user: z.string(),
    password: z.string(),
    language: z.string(),
    client: z.string(),
    role: z.string(),
    organization: z.string().optional(),
    warehouse: z.string().optional()
  }),
  systemLogin: z
    .object({
      user: z.string(),
      password: z.string(),
      language: z.string(),
      client: z.string(),
      role: z.string(),
      organization: z.string().optional(),
      warehouse: z.string().optional()
    })
    .optional(),
  browser: z
    .object({
      headless: z.boolean().default(true),
      browser: z.enum(["chromium", "firefox", "webkit"]).default("chromium"),
      viewport: z
        .object({
          width: z.number().int().positive().default(1900),
          height: z.number().int().positive().default(1000)
        })
        .default({ width: 1900, height: 1000 }),
      timeoutMs: z.number().int().positive().default(30000),
      slowMoMs: z.number().int().min(0).default(0),
      postLoginDelayMs: z.number().int().min(0).default(8000),
      concurrency: z.number().int().positive().default(1)
    })
    .default({
      headless: true,
      browser: "chromium",
      viewport: { width: 1900, height: 1000 },
      timeoutMs: 30000,
      slowMoMs: 0,
      postLoginDelayMs: 8000,
      concurrency: 1
    }),
  output: z.object({
    dir: z.string(),
    systemName: z.string().default("iDempiere"),
    version: z.string().default("unknown")
  }),
  manual: z
    .object({
      language: z.string().default("pt_BR"),
      docsDir: z.string(),
      imagesDir: z.string(),
      publicImageBase: z.string().default("/img/system-manual/idempiere"),
      screenshotDir: z.string().optional(),
      productName: z.string().optional(),
      screenshotSystemName: z.string().optional(),
      clean: z.boolean().default(false),
      javadocBaseUrl: z.string().url().default("https://example.com/javadoc"),
      schemaspyBaseUrl: z.string().url().default("https://example.com/schemaspy/tables"),
      placeholderImage: z.string().optional(),
      labels: manualLabelsSchema.optional()
    })
    .optional(),
  filters: z
    .object({
      includeTypes: z.array(catalogItemTypeSchema).default([
        "Window",
        "Process",
        "Report",
        "Form",
        "Workflow",
        "Task",
        "Info"
      ]),
      menuLimit: z.number().int().min(0).default(0)
    })
    .default({
      includeTypes: ["Window", "Process", "Report", "Form", "Workflow", "Task", "Info"],
      menuLimit: 0
    })
});

export async function loadConfig(path: string): Promise<RunnerConfig> {
  const source = await readFile(path, "utf8");
  const parsed = parseYaml(source);
  const config = configSchema.parse(parsed);
  if (config.manual) {
    config.manual.screenshotDir ??= config.output.dir;
    config.manual.productName ??= config.output.systemName;
    config.manual.screenshotSystemName ??= config.output.systemName;
  }
  return config as RunnerConfig;
}
