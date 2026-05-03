import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { screenshotFileName } from "../catalog/normalize-name.js";
import { withPostgres } from "../db/postgres.js";
import type { CatalogItemType, ManualConfig, RunnerConfig } from "../types.js";
import type { ManualLabels } from "./labels.js";
import { resolveManualLabels, TYPE_PLURAL_LABEL_KEYS } from "./labels.js";
import { assertLanguageInstalled, fetchDictionaryLabels, fetchManualIndex, fetchManualPages } from "./query.js";
import { manualDir, manualFileName, manualImageFileName, renderIndex, renderManualPage } from "./render.js";

const categoryDirsByType: Record<CatalogItemType, string> = {
  Form: "form",
  Info: "info",
  Process: "process",
  Report: "report",
  Task: "task",
  Window: "window",
  Workflow: "workflow"
};

const categoryOrder: CatalogItemType[] = ["Form", "Info", "Process", "Report", "Task", "Window", "Workflow"];

export interface ManualGenerationResult {
  pages: number;
  copiedImages: number;
  placeholderImages: number;
  missingImages: number;
  docsDir: string;
  imagesDir: string;
}

export async function generateManual(config: RunnerConfig, cleanOverride?: boolean): Promise<ManualGenerationResult> {
  if (!config.db) {
    throw new Error("Missing db config. Manual generation needs database access.");
  }
  if (!config.manual) {
    throw new Error("Missing manual config. Add a manual section to the YAML config.");
  }

  const manual = config.manual;
  const shouldClean = cleanOverride ?? manual.clean;
  const docsDir = resolve(manual.docsDir);
  const imagesDir = resolve(manual.imagesDir);

  await prepareOutput(docsDir, imagesDir, shouldClean);

  const { pages, indexItems, labels } = await withPostgres(config.db, async (client) => {
    await assertLanguageInstalled(client, manual.language);
    const dictLabels = await fetchDictionaryLabels(client, manual.language);
    return {
      pages: await fetchManualPages(client, manual),
      indexItems: await fetchManualIndex(client, manual),
      labels: resolveManualLabels(manual.language, dictLabels, manual.labels)
    };
  });

  for (const type of categoryOrder) {
    await mkdir(join(docsDir, categoryDirsByType[type]), { recursive: true });
  }
  await mkdir(imagesDir, { recursive: true });

  let copiedImages = 0;
  let placeholderImages = 0;
  let missingImages = 0;

  for (const page of pages) {
    const dir = manualDir(page.type);
    await writeFile(join(docsDir, dir, manualFileName(page, config.output.version)), renderManualPage(page, manual, labels, config.output.version), "utf8");

    const imageResult = await copyImage(page, manual, config.output.version);
    if (imageResult === "copied") {
      copiedImages += 1;
    } else if (imageResult === "placeholder") {
      placeholderImages += 1;
    } else {
      missingImages += 1;
    }
  }

  await writeCategories(docsDir, labels);
  await writeFile(join(docsDir, "index.md"), renderIndex(indexItems, manual.productName, labels, config.output.version), "utf8");

  return {
    pages: pages.length,
    copiedImages,
    placeholderImages,
    missingImages,
    docsDir,
    imagesDir
  };
}

async function prepareOutput(docsDir: string, imagesDir: string, clean: boolean): Promise<void> {
  await mkdir(docsDir, { recursive: true });
  await mkdir(imagesDir, { recursive: true });
  if (!clean) {
    return;
  }

  await cleanDir(docsDir);
  await cleanDir(imagesDir);
}

async function cleanDir(dir: string): Promise<void> {
  const entries = await readdir(dir, { withFileTypes: true });
  await Promise.all(entries.map((entry) => rm(join(dir, entry.name), { recursive: true, force: true })));
}

async function copyImage(
  page: Parameters<typeof manualFileName>[0],
  config: ManualConfig,
  version: string
): Promise<"copied" | "placeholder" | "missing"> {
  const destination = join(resolve(config.imagesDir), manualImageFileName(page, config, version));
  const source = join(resolve(config.screenshotDir), screenshotFileName(page.name, page.type, config.screenshotSystemName, version));

  if (await exists(source)) {
    await cp(source, destination, { force: true });
    return "copied";
  }

  if (config.placeholderImage && (await exists(config.placeholderImage))) {
    await cp(config.placeholderImage, destination, { force: false });
    return "placeholder";
  }

  return "missing";
}

async function writeCategories(docsDir: string, labels: ManualLabels): Promise<void> {
  await Promise.all(
    categoryOrder.map((type, index) =>
      writeFile(
        join(docsDir, categoryDirsByType[type], "_category_.json"),
        `${JSON.stringify({ label: labels[TYPE_PLURAL_LABEL_KEYS[type]], position: index + 1, collapsed: true }, null, 2)}\n`,
        "utf8"
      )
    )
  );
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}
