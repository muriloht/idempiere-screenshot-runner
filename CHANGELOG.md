# Changelog

All notable changes to this project will be documented in this file.

The format is loosely based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- `output.optimizeImages` config flag (default `true`). Re-encodes each
  captured PNG with `sharp` (palette quantization, lossless compression
  level 9, effort 10) right after Playwright writes it. Typical 50-70%
  size reduction with no perceptible quality loss for UI screenshots.
  Adds `sharp` as a runtime dependency.
- `slugify` helper in `src/catalog/normalize-name.ts` that mirrors
  `TypeConverterUtils.slugify` from `idempiere-rest`, so manual page
  URLs match the slugs exposed by the REST API.
- `manual.menuTreeId` config option (default `10`) for installations that
  use a non-standard iDempiere main menu tree.
- `CHANGELOG.md` and explicit `files` whitelist in `package.json` so
  `npm publish` only ships the runtime, docs, license and example config.
- README sections covering `login.language` pitfall, known limitations
  (WebUI/ZK coupling, stale screenshots, data-dependent screens) and a
  contribution / bug-report guide.
- `prepublishOnly` script that builds before publishing.

### Changed
- **Manual filenames are now slug-based and unversioned.** Per-object
  pages emit as `manual/<type>/<slug>.mdx` (e.g.
  `manual/window/business-partner.mdx`) instead of the previous
  `<Name>_<Type>_ID-<id>_v<Version>.mdx`. Slugs are derived from the
  untranslated `AD_Window.Name`/`AD_Process.Name`/etc., matching
  `idempiere-rest`'s `slugify`, so URLs stay stable across locales.
  Multi-version snapshots are now expected to be handled by Docusaurus
  itself (`docusaurus docs:version`), not by encoding the version in
  filenames.
- **Manual images are co-located with each MDX page** under
  `manual/<type>/img/<slug>.png` and referenced via relative paths
  (`![](./img/<slug>.png)`). This lets Docusaurus's `docs:version`
  copy the images into the version snapshot automatically, so v13
  stable pages never lose their original screenshots when v14 Next
  regenerates. The `manual.imagesDir` and `manual.publicImageBase`
  config options are removed; the runner now derives the image path
  from `manual.docsDir`. Source PNGs in `screenshots/` keep their
  versioned names.
- **Manual output is now MDX.** Per-object pages are emitted as `.mdx`
  with YAML front-matter (`title`, `sidebar_label`, `description`,
  `tags`) and a small badge row for type and internal id.
- Window pages render each iDempiere tab as a sequential `## Tab: X`
  section instead of a single block of stacked H3s. Docusaurus' right
  TOC then auto-builds the in-page navigation.
- `index.md` is now `index.mdx`. The flat per-category tables are
  replaced by a dense one-line-per-item Markdown list under the
  preserved iDempiere menu hierarchy. Each entry is a plain Markdown
  link (`[Name](./window/Foo.mdx)`) so Docusaurus' MDX loader resolves
  the URL via `transformLinks`.
- Description and Help render as plain Markdown paragraphs instead of
  `:::info` admonitions and collapsed `<details>` blocks, so short text
  no longer becomes oversized boxes.
- Field tables preserve the iDempiere stored case for table names
  (`M_Product.AD_Client_ID`); only the SchemaSpy URL is lowercased
  (`/schemaspy/m_product.html`), matching SchemaSpy's default output.
- Manual Markdown rendering now escapes `{` and `}` as HTML entities, so
  iDempiere help text containing `{0}`-style placeholders no longer
  breaks the Docusaurus MDX build.
- `manual.javadocBaseUrl` and `manual.schemaspyBaseUrl` are now optional.
  When omitted, classnames render as inline code and table names as
  plain text instead of pointing to `https://example.com/...`.
- Process/report parameter rendering no longer filters references by
  `validationtype = 'D'`, aligning behavior with window field rendering.
- `report.md` failure table now shows only the first line of each error;
  full stack/page state remains in `failures.md`.

### Migration notes
- Requires Docusaurus 3 with `preset-classic`. Generated MDX uses
  Markdown links with `.mdx` extensions and stock Infima `badge`
  classes; no extra components or imports are required on the consumer
  site.
- If your Docusaurus sidebar referenced `index.md`, update it to
  `index.mdx` (the route itself is unchanged).
- **URL breaking change.** Existing inbound links to
  `<Name>_<Type>_ID-<id>_v<Version>` pages will 404. Re-run
  `node dist/cli.js manual --config config.yaml --clean` after
  upgrading to regenerate the manual under the new slug layout, then
  let Docusaurus snapshot the version with
  `npm run docusaurus docs:version <version>`.

### Fixed
- `.claude/`, `.codex/` and `.agents/` are now in `.gitignore`, so AI
  tooling caches do not get tracked or shipped to npm.
- Screenshots now capture the iDempiere content panel
  (`#desktop_tabbox`) instead of the full viewport. Removes the
  iDempiere header, the Favorites/Recent Items sidebar and the Tool
  Tip / How To sidebar from every PNG, while keeping the active tab
  header that carries the window/process title. The "Home" tab is
  hidden via CSS injection so the screenshot only shows the relevant
  tab. Falls back to the previous viewport screenshot when the
  selector is not present.

## [0.1.0]

Initial release: catalog generation, screenshot capture and Docusaurus
manual generation from iDempiere PostgreSQL metadata.
