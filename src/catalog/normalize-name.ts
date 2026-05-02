export function normalizeFileName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[<>:"/\\|?*()[\]+\s-]+/g, "")
    .replace(/[^\w.]/g, "")
    .replace(/_+/g, "_")
    .trim();
}

export function screenshotFileName(name: string, type: string, systemName: string, version: string): string {
  const safeName = normalizeFileName(name);
  const safeSystem = normalizeFileName(systemName);
  const safeVersion = normalizeFileName(version);
  return `${safeName}-${type}_${safeSystem}_v${safeVersion}.png`;
}
