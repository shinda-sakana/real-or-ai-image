// @vitest-environment node
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { pickGalleryItems, validateGallery, type GalleryItem } from "@/lib/gallery";

const item = (id: string, image = `${id}.jpg`): GalleryItem => ({
  id,
  image: `/gallery/${image}`,
  description: `A real photograph of ${id}`,
  tags: ["photo"],
  source: `https://example.com/${id}`,
  license: "Example license",
});

describe("validateGallery", () => {
  test("reports duplicate ids, empty descriptions, missing images, and too few valid entries", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "guess-gallery-"));
    await writeFile(path.join(root, "one.jpg"), "image");

    const errors = await validateGallery(
      [item("one"), { ...item("one", "missing.jpg"), description: "" }],
      root,
    );

    expect(errors).toEqual(expect.arrayContaining([
      expect.stringContaining("重复 ID: one"),
      expect.stringContaining("description 不能为空"),
      expect.stringContaining("图片不存在"),
      expect.stringContaining("至少需要 3 个有效图库条目"),
    ]));
  });
});

describe("pickGalleryItems", () => {
  test("returns the requested number without duplicates using injected randomness", () => {
    const selected = pickGalleryItems([item("a"), item("b"), item("c"), item("d")], 3, () => 0.5);
    expect(selected).toHaveLength(3);
    expect(new Set(selected.map(({ id }) => id)).size).toBe(3);
  });

  test("rejects a request larger than the gallery", () => {
    expect(() => pickGalleryItems([item("a")], 3)).toThrow("图库有效条目不足 3 项");
  });
});
