# iDempiere Screenshot Runner

External TypeScript/Playwright runner for capturing iDempiere WebUI screenshots and generating Docusaurus MDX manual pages from PostgreSQL metadata.

## Features

- Builds a menu catalog from iDempiere database metadata.
- Captures screenshots for windows, processes, reports, forms, workflows, tasks, and info windows.
- Writes execution reports with captured and failed items.
- Generates Docusaurus MDX manual pages with tabs, admonitions, and a card-grid index.
- Copies screenshots to the manual public image directory.
- Generates `_category_.json` files and `index.mdx`.

## Requirements

- Node.js 22, or another version compatible with this project's `tsconfig`.
- Network access to the iDempiere PostgreSQL database.
- Network access to the iDempiere WebUI.
- The iDempiere server must be running with the
  `server.product.functionaltest` launcher (selected via the
  `org.eclipse.equinox.simpleconfigurator/bundles.info` /
  `config.ini` shipped with that product). The default
  `server.product` launcher enables interactive prompts, the
  *Welcome* dialog and other UX guards that block headless
  Playwright runs. The functional test product disables them,
  which is what makes the global search → open item flow used
  by this runner reliable.
- A Docusaurus 3 site (preset-classic) to host the generated
  manual. The output uses stock Markdown plus Infima `badge`
  classes; no extra components or theme swizzling is required.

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
- `output`: screenshot directory, system name, version, and image optimization.
- `manual`: Markdown destination and manual language.
- `filters`: included screen types and optional menu limit.

Keep `config.yaml` local. It usually contains credentials and is ignored by Git.

> **Heads up on `login.language`** — the WebUI login combobox expects the
> visible language label, not the AD code (e.g. `English (US)`,
> `Português (Brasil)`, `Español (Colombia)`). Mismatching this is the most
> common cause of `Timeout waiting for ZK selector` on login.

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
- `manual.productName` is used as the title of the manual index page.
- `manual.screenshotSystemName` must match the `output.systemName` used when screenshots were captured. Otherwise the manual generator looks for files that do not exist and falls back to the placeholder image (or "missing").
- `output.optimizeImages` (default `true`) re-encodes each captured PNG with `sharp` using palette quantization, typically cutting file size by 50-70% with no perceptible quality loss for UI screenshots. Set to `false` to keep raw Playwright PNG output.
- `manual.menuTreeId` defaults to `10`, which is the standard iDempiere main menu tree. Override it if your installation uses a custom tree.
- `manual.javadocBaseUrl` and `manual.schemaspyBaseUrl` are optional. When set, classnames and table names become hyperlinks; otherwise they render as inline code/text.
- `browser.concurrency` can greatly speed up screenshot capture, but it also increases load on the iDempiere server. Concurrency above ~20 is aggressive and may destabilize ZK sessions.

### Generated layout

- Per-object pages live under `manual/<type>/<slug>.mdx`, where `<slug>`
  comes from the untranslated `AD_Window.Name`/`AD_Process.Name`/etc.
  put through the same `slugify` used by `idempiere-rest`. Example:
  `manual/window/business-partner.mdx`, `manual/process/order-batch-process.mdx`.
- Slugs are deliberately language-independent so URLs stay stable across
  the configured `manual.language`.
- Filenames carry no version. Multi-version snapshots are handled by
  Docusaurus itself via `npm run docusaurus docs:version <version>`,
  which copies the current `docs/manual/**` tree into
  `versioned_docs/version-<version>/manual/**`.
- Images sit **co-located** with each MDX in `manual/<type>/img/<slug>.png`
  and are referenced via relative paths (`![alt](./img/<slug>.png)`),
  so Docusaurus's versioning copies them into the snapshot automatically.
  No `static/` path coordination is required between releases.
- The PNGs captured in `output.dir` keep their internal versioned
  filenames; only the published copies use the slug name.
- Per-object pages use YAML front-matter (`title`, `sidebar_label`,
  `description`, `tags`) and an Infima badge row for type and internal id.
  Description and Help render as plain Markdown paragraphs, so short
  text does not blow up into oversized boxes.
- Window pages emit each iDempiere tab as a sequential `## Tab: X`
  section. Docusaurus' right TOC then auto-builds the in-page
  navigation, and `Ctrl+F` works across the whole window.
- The `index.mdx` mirrors the iDempiere menu hierarchy as headings and
  lists each item as a one-line Markdown link
  (`- **[Name](./window/business-partner.mdx)** — Type · technical info`).
  The `.mdx` extension lets Docusaurus' `transformLinks` resolve the
  right doc URL.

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

## Screenshot Cropping

Screenshots target `#desktop_tabbox` — the iDempiere tab container —
instead of the full viewport. This drops the iDempiere header, the
left Favorites/Recent Items sidebar and the right Tool Tip / How To
sidebar from every PNG, so screenshots across the manual stop showing
redundant chrome. The active tab header is kept, which gives each
screenshot a labeled top bar (e.g. `Business Partner Group: Staff`).

A small CSS injection hides the inactive `Home` tab and the per-tab
close button so they don't pollute the cropped image. If your
iDempiere customization replaces or hides `#desktop_tabbox`, the
runner falls back to the full viewport screenshot. The selector is
stable across recent iDempiere versions (tested on 14.x); if it
changes, override `captureContent` and `applyCaptureStyles` in
`src/browser/webui.ts`.

## Known Limitations

- **WebUI/ZK coupling.** Item navigation uses the iDempiere global search
  box. When two menu entries share the same name, the first match wins and
  the screenshot may be of an unintended object.
- **Menu name vs object name.** The generated manual deduplicates by object
  ID, so multiple menu entries pointing to the same window collapse into
  one page. The page is named after the object, not the menu.
- **Stale screenshots.** Captured PNGs in `output.dir` embed
  `output.systemName` and `output.version` in their filenames, so
  changing either invalidates them. The same applies to changing
  `adLanguage`, since the captured filename is keyed off the menu name
  in that language. Generated `manual/` filenames are slug-based and
  do not embed the version.
- **Data-dependent screens.** Windows that require existing rows or a
  specific document state may capture a "Find" dialog or an empty grid.
  The runner auto-confirms standard Find dialogs but will not seed data.
- **Hardcoded action codes.** `W/P/R/X/F/T/I` map to Window/Process/Report/
  Form/Workflow/Task/Info. Custom action codes are ignored.
- **Performance on large catalogs.** Catalog and manual queries are not
  paginated; in tenants with several thousand menus they may take minutes.
- **No automated tests yet.** Validate output against your own iDempiere
  before relying on it for documentation pipelines.

## Contributing

Issues and pull requests are welcome. Useful information to include in
bug reports:

- iDempiere version (`output.version`) and language (`adLanguage`,
  `manual.language`).
- Output of `node dist/cli.js --help`.
- The relevant section of `screenshots/failures.md` (or the equivalent
  `failures.json`) when reporting capture errors.
- For SQL/manual issues: PostgreSQL schema name and tree id, plus the
  failing menu/object id.

Run `npm run check` before opening a PR. The project has no test suite
yet; smoke testing against a real iDempiere instance is appreciated.

Report issues at <https://github.com/muriloht/idempiere-screenshot-runner/issues>.

## License

Released under the GNU General Public License v3.0 or later. See [LICENSE](LICENSE).

## Origin

Inspired by earlier screenshot automation and SQL/shell-based manual generation flows in the iDempiere community. This runner replaces those with an external TypeScript/Playwright pipeline and a PostgreSQL-driven Markdown generator.
