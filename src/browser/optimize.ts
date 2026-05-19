import { writeFile } from "node:fs/promises";
import sharp from "sharp";

export async function optimizePng(file: string): Promise<void> {
  const buffer = await sharp(file)
    .png({ palette: true, quality: 95, effort: 10, compressionLevel: 9 })
    .toBuffer();
  await writeFile(file, buffer);
}
