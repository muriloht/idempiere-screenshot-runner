import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { screenshotFileName } from "../catalog/normalize-name.js";
import { withPostgres } from "../db/postgres.js";
import type { ManualConfig, RunnerConfig } from "../types.js";
import { fetchManualIndex, fetchManualPages } from "./query.js";
import { manualDir, manualFileName, manualImageFileName, renderIndex, renderManualPage } from "./render.js";

const categoryLabels = {
  form: "Formularios",
  info: "Info Windows",
  process: "Processos",
  report: "Relatorios",
  task: "Tarefas",
  window: "Janelas",
  workflow: "Fluxos de Trabalho"
} as const;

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

  const { pages, indexItems } = await withPostgres(config.db, async (client) => ({
    pages: await fetchManualPages(client, manual),
    indexItems: await fetchManualIndex(client, manual)
  }));

  for (const dir of Object.keys(categoryLabels)) {
    await mkdir(join(docsDir, dir), { recursive: true });
  }
  await mkdir(imagesDir, { recursive: true });

  let copiedImages = 0;
  let placeholderImages = 0;
  let missingImages = 0;

  for (const page of pages) {
    const dir = manualDir(page.type);
    await writeFile(join(docsDir, dir, manualFileName(page, config.output.version)), renderManualPage(page, manual, config.output.version), "utf8");

    const imageResult = await copyImage(page, manual, config.output.version);
    if (imageResult === "copied") {
      copiedImages += 1;
    } else if (imageResult === "placeholder") {
      placeholderImages += 1;
    } else {
      missingImages += 1;
    }
  }

  await writeCategories(docsDir);
  await writeFile(join(docsDir, "index.md"), renderIndex(indexItems, manual.productName, config.output.version), "utf8");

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

async function writeCategories(docsDir: string): Promise<void> {
  await Promise.all(
    Object.entries(categoryLabels).map(([dir, label], index) =>
      writeFile(
        join(docsDir, dir, "_category_.json"),
        `${JSON.stringify({ label, position: index + 1, collapsed: true }, null, 2)}\n`,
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
