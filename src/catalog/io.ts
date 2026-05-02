import { readFile, writeFile } from "node:fs/promises";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import type { CatalogItem } from "../types.js";

const columns = ["id", "type", "name", "searchName", "accessLevel", "loginMode", "action", "menuId", "sourceId"] as const;

export async function readCatalog(path: string): Promise<CatalogItem[]> {
  const source = await readFile(path, "utf8");
  if (path.endsWith(".json")) {
    return JSON.parse(source) as CatalogItem[];
  }

  return parse(source, {
    columns: true,
    skip_empty_lines: true,
    cast: (value, context) => {
      if ((context.column === "menuId" || context.column === "sourceId") && value !== "") {
        return Number(value);
      }
      return value;
    }
  }) as CatalogItem[];
}

export async function writeCatalog(path: string, items: CatalogItem[]): Promise<void> {
  if (path.endsWith(".json")) {
    await writeFile(path, `${JSON.stringify(items, null, 2)}\n`, "utf8");
    return;
  }

  await writeFile(
    path,
    stringify(items, {
      header: true,
      columns
    }),
    "utf8"
  );
}
