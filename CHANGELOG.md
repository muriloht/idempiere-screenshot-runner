# Changelog

All notable changes to this project will be documented in this file.

The format is loosely based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- `manual.menuTreeId` config option (default `10`) for installations that
  use a non-standard iDempiere main menu tree.
- `CHANGELOG.md` and explicit `files` whitelist in `package.json` so
  `npm publish` only ships the runtime, docs, license and example config.
- README sections covering `login.language` pitfall, known limitations
  (WebUI/ZK coupling, stale screenshots, data-dependent screens) and a
  contribution / bug-report guide.
- `prepublishOnly` script that builds before publishing.

### Changed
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

### Fixed
- `.claude/`, `.codex/` and `.agents/` are now in `.gitignore`, so AI
  tooling caches do not get tracked or shipped to npm.

## [0.1.0]

Initial release: catalog generation, screenshot capture and Docusaurus
manual generation from iDempiere PostgreSQL metadata.
