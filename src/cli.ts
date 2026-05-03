#!/usr/bin/env node
import { Command } from "commander";
import { dirname } from "node:path";
import { mkdir } from "node:fs/promises";
import { loadConfig } from "./config.js";
import { readCatalog, writeCatalog } from "./catalog/io.js";
import { fetchCatalog } from "./db/catalog-query.js";
import { withPostgres } from "./db/postgres.js";
import { runScreenshots } from "./browser/webui.js";
import { writeReports } from "./report/report.js";
import { generateManual } from "./manual/generate.js";

const program = new Command();

program
  .name("idempiere-screenshots")
  .description("Generate standard iDempiere WebUI screenshots from database metadata or a catalog file.")
  .version("0.1.0");

program
  .command("catalog")
  .description("Generate a catalog file from iDempiere metadata tables.")
  .requiredOption("-c, --config <path>", "YAML config file")
  .requiredOption("-o, --out <path>", "Output catalog path, .csv or .json")
  .action(async (options: { config: string; out: string }) => {
    const config = await loadConfig(options.config);
    if (!config.db) {
      throw new Error("Missing db config. Catalog generation needs database access.");
    }

    const items = await withPostgres(config.db, (client) => fetchCatalog(client, config));
    await mkdir(dirname(options.out), { recursive: true });
    await writeCatalog(options.out, items);
    console.log(`Catalog written: ${options.out} (${items.length} items)`);
  });

program
  .command("run")
  .description("Capture screenshots using a catalog file or database metadata.")
  .requiredOption("-c, --config <path>", "YAML config file")
  .option("--catalog <path>", "Catalog path, .csv or .json")
  .action(async (options: { config: string; catalog?: string }) => {
    const config = await loadConfig(options.config);
    const items = options.catalog
      ? await readCatalog(options.catalog)
      : await loadCatalogFromDatabase(config);

    const results = await runScreenshots(config, items);
    await writeReports(config.output.dir, results);

    const failed = results.filter((result) => !result.ok).length;
    console.log(`Screenshots finished: ${results.length - failed}/${results.length} captured`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  });

program
  .command("manual")
  .description("Generate Docusaurus Markdown manual pages from iDempiere metadata and captured screenshots.")
  .requiredOption("-c, --config <path>", "YAML config file")
  .option("--clean", "Remove existing generated docs and images before writing")
  .action(async (options: { config: string; clean?: boolean }) => {
    const config = await loadConfig(options.config);
    const result = await generateManual(config, options.clean ? true : undefined);
    console.log(`Manual written: ${result.pages} pages`);
    console.log(`Docs: ${result.docsDir}`);
    console.log(`Images: ${result.imagesDir}`);
    console.log(
      `Images copied: ${result.copiedImages}, placeholders: ${result.placeholderImages}, placeholderMissing: ${result.placeholderMissingImages}, kept: ${result.keptImages}, missing: ${result.missingImages}`
    );
  });

program.parseAsync().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

async function loadCatalogFromDatabase(config: Awaited<ReturnType<typeof loadConfig>>) {
  if (!config.db) {
    throw new Error("Missing --catalog and db config. Provide one of them.");
  }

  return withPostgres(config.db, (client) => fetchCatalog(client, config));
}
