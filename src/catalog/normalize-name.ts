export function normalizeFileName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[<>:"/\\|?*()[\]+\s-]+/g, "")
    .replace(/[^\w.]/g, "")
    .replace(/_+/g, "_")
    .trim();
}

const SLUG_SEPARATORS = /[\s!"#$%&'()*+,./:;<=>?@\[\\\]^`{|}~]/g;
const SLUG_NONLATIN = /[^\w-]/g;

export function slugify(input: string): string {
  return input
    .replace(SLUG_SEPARATORS, "-")
    .normalize("NFD")
    .replace(SLUG_NONLATIN, "")
    .toLowerCase()
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
}

export function screenshotFileName(name: string, type: string, systemName: string, version: string): string {
  const safeName = normalizeFileName(name);
  const safeSystem = normalizeFileName(systemName);
  const safeVersion = normalizeFileName(version);
  return `${safeName}-${type}_${safeSystem}_v${safeVersion}.png`;
}
