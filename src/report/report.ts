import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { writeCatalog } from "../catalog/io.js";
import type { ScreenshotResult } from "../types.js";

export async function writeReports(outputDir: string, results: ScreenshotResult[]): Promise<void> {
  await mkdir(outputDir, { recursive: true });
  await writeFile(join(outputDir, "manifest.json"), `${JSON.stringify(results, null, 2)}\n`, "utf8");
  await writeFile(join(outputDir, "report.md"), renderMarkdown(results), "utf8");

  const failedItems = results.filter((result) => !result.ok).map((result) => result.item);
  if (failedItems.length > 0) {
    await writeCatalog(join(outputDir, "failed-catalog.csv"), failedItems);
    await writeFile(join(outputDir, "failures.json"), `${JSON.stringify(results.filter((result) => !result.ok), null, 2)}\n`, "utf8");
    await writeFile(join(outputDir, "failures.md"), renderFailures(results), "utf8");
  }
}

function renderMarkdown(results: ScreenshotResult[]): string {
  const ok = results.filter((result) => result.ok);
  const failed = results.filter((result) => !result.ok);
  const lines = [
    "# iDempiere Screenshot Report",
    "",
    `- Total: ${results.length}`,
    `- Success: ${ok.length}`,
    `- Failed: ${failed.length}`,
    ""
  ];

  if (failed.length > 0) {
    lines.push("## Failed", "");
    lines.push(...renderFailureSummary(failed), "");
    lines.push("Retry these items with:");
    lines.push("");
    lines.push("```bash");
    lines.push("node dist/cli.js run --config config.yaml --catalog screenshots/failed-catalog.csv");
    lines.push("```");
    lines.push("");
    lines.push("| Type | Name | Category | Error |");
    lines.push("|:---|:---|:---|:---|");
    for (const result of failed) {
      const firstLine = result.error?.split("\n")[0] ?? "";
      lines.push(
        `| ${result.item.type} | ${escapeCell(result.item.name)} | ${escapeCell(result.failureCategory ?? "")} | ${escapeCell(firstLine)} |`
      );
    }
    lines.push("");
    lines.push("See `failures.md` for full error stacks and page state.");
    lines.push("");
  }

  lines.push("## Captured", "");
  lines.push("| Type | Name | File |");
  lines.push("|:---|:---|:---|");
  for (const result of ok) {
    lines.push(`| ${result.item.type} | ${escapeCell(result.item.name)} | ${escapeCell(result.file ?? "")} |`);
  }
  lines.push("");

  return `${lines.join("\n")}\n`;
}

function renderFailures(results: ScreenshotResult[]): string {
  const failed = results.filter((result) => !result.ok);
  const lines = ["# iDempiere Screenshot Failures", "", ...renderFailureSummary(failed), ""];

  for (const result of failed) {
    lines.push(`## ${result.item.type}: ${result.item.name}`);
    lines.push("");
    lines.push(`- id: ${result.item.id}`);
    lines.push(`- loginMode: ${result.loginMode ?? result.item.loginMode ?? "standard"}`);
    lines.push(`- accessLevel: ${result.item.accessLevel ?? ""}`);
    lines.push(`- category: ${result.failureCategory ?? ""}`);
    lines.push(`- worker: ${result.workerId ?? ""}`);
    lines.push(`- stage: ${result.stage ?? ""}`);
    lines.push(`- error: ${result.error ?? ""}`);
    if (result.pageState) {
      lines.push(`- url: ${result.pageState.url ?? ""}`);
      lines.push(`- selectedTabs: ${(result.pageState.selectedTabs ?? []).join(", ")}`);
      lines.push(`- globalSearch: ${result.pageState.globalSearch ?? ""}`);
      if (result.pageState.visibleDialogText) {
        lines.push(`- visibleDialogText: ${result.pageState.visibleDialogText.replace(/\n/g, " ")}`);
      }
      lines.push("");
      lines.push("```text");
      lines.push(result.pageState.body ?? "");
      lines.push("```");
    }
    lines.push("");
  }

  return `${lines.join("\n")}\n`;
}

function renderFailureSummary(failed: ScreenshotResult[]): string[] {
  const byCategory = countBy(failed, (result) => result.failureCategory ?? "unknown");
  const byLoginMode = countBy(failed, (result) => result.loginMode ?? result.item.loginMode ?? "standard");
  const lines = ["### Summary", ""];

  lines.push("By category:");
  for (const [key, count] of Object.entries(byCategory).sort()) {
    lines.push(`- ${key}: ${count}`);
  }

  lines.push("");
  lines.push("By login mode:");
  for (const [key, count] of Object.entries(byLoginMode).sort()) {
    lines.push(`- ${key}: ${count}`);
  }

  return lines;
}

function countBy<T>(items: T[], getKey: (item: T) => string): Record<string, number> {
  return items.reduce<Record<string, number>>((acc, item) => {
    const key = getKey(item);
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ");
}
