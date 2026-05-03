import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { screenshotFileName } from "../catalog/normalize-name.js";
import { withPostgres } from "../db/postgres.js";
import type { ManualConfig, RunnerConfig } from "../types.js";
import { MANUAL_DIRS, MANUAL_TYPE_ORDER } from "./categories.js";
import type { ManualLabels } from "./labels.js";
import { resolveManualLabels, TYPE_PLURAL_LABEL_KEYS } from "./labels.js";
import type { ManualPage } from "./model.js";
import { assertLanguageInstalled, fetchDictionaryLabels, fetchManualIndex, fetchManualPages } from "./query.js";
import { manualFileName, manualImageFileName, renderIndex, renderManualPage } from "./render.js";

export interface ManualGenerationResult {
  pages: number;
  copiedImages: number;
  placeholderImages: number;
  placeholderMissingImages: number;
  keptImages: number;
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
  const db = config.db;
  const shouldClean = cleanOverride ?? manual.clean;
  const docsDir = resolve(manual.docsDir);
  const imagesDir = resolve(manual.imagesDir);

  await prepareOutput(docsDir, imagesDir, shouldClean);

  const { pages, indexItems, labels } = await withPostgres(db, async (client) => {
    await assertLanguageInstalled(client, manual.language);
    const dictLabels = await fetchDictionaryLabels(client, manual.language);
    return {
      pages: await fetchManualPages(client, manual, db.schema, config.adLanguage),
      indexItems: await fetchManualIndex(client, manual),
      labels: resolveManualLabels(manual.language, dictLabels, manual.labels)
    };
  });

  for (const type of MANUAL_TYPE_ORDER) {
    await mkdir(join(docsDir, MANUAL_DIRS[type]), { recursive: true });
  }
  await mkdir(imagesDir, { recursive: true });

  let copiedImages = 0;
  let placeholderImages = 0;
  let placeholderMissingImages = 0;
  let keptImages = 0;
  let missingImages = 0;

  for (const page of pages) {
    const dir = MANUAL_DIRS[page.type];
    await writeFile(join(docsDir, dir, manualFileName(page, config.output.version)), renderManualPage(page, manual, labels, config.output.version), "utf8");

    const imageResult = await copyImage(page, manual, config.output.version);
    if (imageResult === "copied") {
      copiedImages += 1;
    } else if (imageResult === "placeholder") {
      placeholderImages += 1;
    } else if (imageResult === "placeholder-missing") {
      placeholderMissingImages += 1;
    } else if (imageResult === "kept") {
      keptImages += 1;
    } else {
      missingImages += 1;
    }
  }

  await writeCategories(docsDir, labels);
  await writeFile(join(docsDir, "index.mdx"), renderIndex(indexItems, manual.productName, labels, config.output.version), "utf8");

  return {
    pages: pages.length,
    copiedImages,
    placeholderImages,
    placeholderMissingImages,
    keptImages,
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
  page: ManualPage,
  config: ManualConfig,
  version: string
): Promise<"copied" | "placeholder" | "placeholder-missing" | "kept" | "missing"> {
  const destination = join(resolve(config.imagesDir), manualImageFileName(page, config, version));

  for (const screenshotName of page.screenshotNames) {
    const source = join(
      resolve(config.screenshotDir),
      screenshotFileName(screenshotName, page.type, config.screenshotSystemName, version)
    );
    if (await exists(source)) {
      await cp(source, destination, { force: true });
      return "copied";
    }
  }

  if (await exists(destination)) {
    return "kept";
  }

  if (config.placeholderImage) {
    if (await exists(config.placeholderImage)) {
      await cp(config.placeholderImage, destination, { force: false });
      return "placeholder";
    }
    return "placeholder-missing";
  }

  return "missing";
}

async function writeCategories(docsDir: string, labels: ManualLabels): Promise<void> {
  await Promise.all(
    MANUAL_TYPE_ORDER.map((type, index) =>
      writeFile(
        join(docsDir, MANUAL_DIRS[type], "_category_.json"),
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
