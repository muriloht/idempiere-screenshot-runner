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

- `manual.language` controls the language used when reading translated iDempiere metadata.
- `manual.productName` defines the product name used in generated manual image filenames.
- `manual.screenshotSystemName` must match the `output.systemName` used when screenshots were captured.
- `manual.publicImageBase` must match the public image path used by Docusaurus.
- `browser.concurrency` can greatly speed up screenshot capture, but it also increases load on the iDempiere server.

## Origin

This project was extracted from the screenshot automation work in `brerp-screenshot`, replacing the original Java/Selenium flow with an external TypeScript/Playwright runner.

The Markdown manual generation was inspired by the previous `idempiere-stuff/genwikipages` flow, which generated pages from SQL and shell scripts. In this runner, that step was migrated to PostgreSQL queries and TypeScript rendering.
