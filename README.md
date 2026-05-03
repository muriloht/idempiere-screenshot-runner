# iDempiere Screenshot Runner

External TypeScript/Playwright runner for capturing iDempiere WebUI screenshots and generating Docusaurus Markdown manual pages from PostgreSQL metadata.

## Features

- Builds a menu catalog from iDempiere database metadata.
- Captures screenshots for windows, processes, reports, forms, workflows, tasks, and info windows.
- Writes execution reports with captured and failed items.
- Generates Docusaurus Markdown manual pages.
- Copies screenshots to the manual public image directory.
- Generates `_category_.json` files and `index.md`.

## Requirements

- Node.js 22, or another version compatible with this project's `tsconfig`.
- Network access to the iDempiere PostgreSQL database.
- Network access to the iDempiere WebUI.

## Installation

```bash
npm install
npx playwright install chromium
```

## Configuration

Copy the example config:

```bash
cp config.example.yaml config.yaml
```

Then adjust the main sections:

- `url`: iDempiere WebUI URL.
- `adLanguage`: language used for screenshot catalog labels.
- `db`: iDempiere PostgreSQL connection.
- `login`: user, password, language, client, and role for tenant-level screens.
- `systemLogin`: optional login for system-level screens.
- `browser`: browser, viewport, timeout, and concurrency settings.
- `output`: screenshot directory, system name, and version.
- `manual`: Markdown/image destinations and manual language.
- `filters`: included screen types and optional menu limit.

Keep `config.yaml` local. It usually contains credentials and is ignored by Git.

## Build

```bash
npm run build
```

To check TypeScript without writing `dist/`:

```bash
npm run check
```

## Generate A Catalog

```bash
node dist/cli.js catalog --config config.yaml --out catalog.csv
```

JSON output is also supported:

```bash
node dist/cli.js catalog --config config.yaml --out catalog.json
```

## Capture Screenshots

Using a catalog file:

```bash
node dist/cli.js run --config config.yaml --catalog catalog.csv
```

Or directly from the database:

```bash
node dist/cli.js run --config config.yaml
```

The runner writes to `output.dir`:

- `.png` screenshots;
- `manifest.json`;
- `report.md`;
- `failures.*`, when there are failed items.

## Generate The Manual

After capturing screenshots:

```bash
node dist/cli.js manual --config config.yaml
```

To clean the generated documentation directories before writing:

```bash
node dist/cli.js manual --config config.yaml --clean
```

Use `--clean` carefully. It removes the contents of:

- `manual.docsDir`;
- `manual.imagesDir`.

By default, the command does not delete existing files.

## Recommended Workflow

```bash
npm run build
node dist/cli.js catalog --config config.yaml --out catalog.csv
node dist/cli.js run --config config.yaml --catalog catalog.csv
node dist/cli.js manual --config config.yaml
```

## Manual Notes

- `manual.language` controls the language used both for iDempiere metadata translations and for the generated Markdown scaffold (section titles, labels, table headers, Docusaurus category names). The runner verifies that the language is installed in `ad_language` before generating; if it is not, it errors out.
- `manual.productName` defines the product name used in generated manual image filenames and as the title of the manual index page.
- `manual.screenshotSystemName` must match the `output.systemName` used when screenshots were captured.
- `manual.publicImageBase` must match the public image path used by Docusaurus.
- `browser.concurrency` can greatly speed up screenshot capture, but it also increases load on the iDempiere server.

### Label Resolution

The Markdown scaffold (titles, table headers, etc.) is built from a `ManualLabels` table resolved with the following precedence:

1. `manual.labels` overrides from `config.yaml` (highest priority);
2. iDempiere data dictionary (`ad_element_trl`, `ad_table_trl`, `ad_message_trl`) for the configured `manual.language`;
3. Built-in defaults shipped with the runner for the configured language (currently `en_US`, `pt_BR`, and `es_CO`);
4. Built-in `en_US` defaults (final fallback).

Use `manual.labels` to fix anything the dictionary does not cover, or to override translations for terms that vary by deployment. Example:

```yaml
manual:
  language: es_ES
  labels:
    technicalData: Datos Técnicos
    typeWindowsPlural: Ventanas
    processParametersHeading: "Tabla: Parámetros del Proceso"
```

## License

Released under the GNU General Public License v3.0 or later. See [LICENSE](LICENSE).

## Origin

Inspired by earlier screenshot automation and SQL/shell-based manual generation flows in the iDempiere community. This runner replaces those with an external TypeScript/Playwright pipeline and a PostgreSQL-driven Markdown generator.
