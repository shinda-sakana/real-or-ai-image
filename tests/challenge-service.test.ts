// @vitest-environment node
import { describe, expect, test, vi } from "vitest";
import { ChallengeService } from "@/lib/challenge-service";
import { ChallengeStore } from "@/lib/challenge-store";
import type { GalleryItem } from "@/lib/gallery";

const gallery: GalleryItem[] = ["a", "b", "c", "d"].map((id) => ({
  id,
  image: `/gallery/${id}.jpg`,
  description: `photo ${id}`,
  source: `https://example.com/${id}`,
  license: "test",
}));

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(
  generator = vi.fn(async (description: string) => new Uint8Array([description.charCodeAt(6)])),
  analyzer = vi.fn(async () => ({ summary: "AI 图细节不自然。", clues: ["边缘出现粘连。", "纹理存在重复。"] })),
) {
  let id = 0;
  const store = new ChallengeStore({ now: () => 1_000, ttlMs: 60_000 });
  const service = new ChallengeService({
    store,
    loadGallery: async () => gallery,
    generateImage: generator,
    loadSourceImage: async () => new Uint8Array([9]),
    analyzeImages: analyzer,
    random: () => 0.1,
    createId: () => `opaque-${++id}`,
  });
  return { service, store, generator, analyzer };
}

describe("ChallengeService", () => {
  test("creates three unique questions and exposes progress until ready", async () => {
    const { service, store } = setup();
    const { id } = await service.createChallenge();
    const internal = store.get(id)!;
    expect(new Set(internal.questions.map((question) => question.gallery.id)).size).toBe(3);
    expect(service.getChallengeView(id).state).toBe("preparing");

    await settle();
    const view = service.getChallengeView(id);
    expect(view.state).toBe("ready");
    expect(view.progress).toEqual({ completed: 3, failed: 0, total: 3 });
    expect(view.question?.options).toHaveLength(2);
    expect(JSON.stringify(view)).not.toMatch(/real|answerKey|generatedBytes|sourcePath|reveal|clues|summary/i);
  });

  test("reveals each answer and advances only after continue", async () => {
    const { service, store } = setup();
    const { id } = await service.createChallenge();
    await settle();

    for (let round = 0; round < 3; round += 1) {
      const challenge = store.get(id)!;
      const correct = challenge.questions[round].correctOptionId;
      const result = service.submitAnswer(id, correct);
      expect(result.correct).toBe(true);
      expect(result.passed).toBe(round + 1);
      expect(result.state).toBe("revealed");
      expect(result.reveal).toMatchObject({ aiOptionId: correct, summary: "AI 图细节不自然。" });
      expect(service.getChallengeView(id).reveal?.clues).toHaveLength(2);
      expect(() => service.submitAnswer(id, correct)).toThrow("当前关卡已完成");
      const continued = service.continueChallenge(id);
      expect(continued.state).toBe(round < 2 ? "playing" : "finished");
    }
    expect(service.getChallengeView(id)).toMatchObject({ state: "finished", passed: 3 });
    expect(() => service.continueChallenge(id)).toThrow("当前关卡尚未揭晓");
  });

  test("retries only failed generation items", async () => {
    const attempts = new Map<string, number>();
    const generator = vi.fn(async (description: string) => {
      const count = (attempts.get(description) ?? 0) + 1;
      attempts.set(description, count);
      if (description === "photo b" && count === 1) throw new Error("failed");
      return new Uint8Array([1]);
    });
    const { service } = setup(generator);
    const { id } = await service.createChallenge();
    await settle();
    expect(service.getChallengeView(id).state).toBe("error");

    await service.retryChallenge(id);
    await settle();
    expect(service.getChallengeView(id).state).toBe("ready");
    expect(generator).toHaveBeenCalledTimes(4);
  });

  test("retries failed analysis without regenerating the image", async () => {
    let failed = false;
    const analyzer = vi.fn(async () => {
      if (!failed) {
        failed = true;
        throw new Error("analysis failed");
      }
      return { summary: "局部异常。", clues: ["边缘异常。", "纹理异常。"] };
    });
    const { service, generator } = setup(undefined, analyzer);
    const { id } = await service.createChallenge();
    await settle();
    expect(service.getChallengeView(id).state).toBe("error");

    await service.retryChallenge(id);
    expect(service.getChallengeView(id).state).toBe("ready");
    expect(generator).toHaveBeenCalledTimes(3);
    expect(analyzer).toHaveBeenCalledTimes(4);
  });

  test("expires challenges using the store clock", async () => {
    let now = 0;
    const store = new ChallengeStore({ now: () => now, ttlMs: 10 });
    store.set({ id: "gone", createdAt: 0, state: "preparing", currentRound: 0, passed: 0, questions: [] });
    now = 11;
    expect(store.get("gone")).toBeUndefined();
  });
});
