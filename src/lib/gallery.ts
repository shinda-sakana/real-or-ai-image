import { access, readFile } from "node:fs/promises";
import path from "node:path";

export interface GalleryItem {
  id: string;
  image: string;
  description: string;
  tags?: string[];
  source: string;
  license: string;
}

export async function validateGallery(items: GalleryItem[], publicRoot: string): Promise<string[]> {
  const errors: string[] = [];
  const counts = new Map<string, number>();
  for (const entry of items) counts.set(entry.id, (counts.get(entry.id) ?? 0) + 1);

  let validCount = 0;
  for (const entry of items) {
    let valid = true;
    if ((counts.get(entry.id) ?? 0) > 1) {
      errors.push(`重复 ID: ${entry.id}`);
      valid = false;
    }
    if (!entry.description.trim()) {
      errors.push(`${entry.id}: description 不能为空`);
      valid = false;
    }
    try {
      await access(path.join(publicRoot, path.basename(entry.image)));
    } catch {
      errors.push(`${entry.id}: 图片不存在 ${entry.image}`);
      valid = false;
    }
    if (valid) validCount += 1;
  }

  if (validCount < 3) errors.push(`至少需要 3 个有效图库条目，当前 ${validCount} 个`);
  return [...new Set(errors)];
}

export async function loadGallery(): Promise<GalleryItem[]> {
  const manifestPath = path.join(process.cwd(), "gallery", "manifest.json");
  const items = JSON.parse(await readFile(manifestPath, "utf8")) as GalleryItem[];
  const errors = await validateGallery(items, path.join(process.cwd(), "public", "gallery"));
  if (errors.length) throw new Error(`图库校验失败：\n${errors.join("\n")}`);
  return items;
}

export function pickGalleryItems(
  items: GalleryItem[],
  count: number,
  random: () => number = Math.random,
): GalleryItem[] {
  if (items.length < count) throw new Error(`图库有效条目不足 ${count} 项`);
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy.slice(0, count);
}
