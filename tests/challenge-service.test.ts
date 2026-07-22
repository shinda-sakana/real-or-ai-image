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

function setup(generator = vi.fn(async (description: string) => new Uint8Array([description.charCodeAt(6)]))) {
  let id = 0;
  const store = new ChallengeStore({ now: () => 1_000, ttlMs: 60_000 });
  const service = new ChallengeService({
    store,
    loadGallery: async () => gallery,
    generateImage: generator,
    random: () => 0.1,
    createId: () => `opaque-${++id}`,
  });
  return { service, store, generator };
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
    expect(JSON.stringify(view)).not.toMatch(/real|answerKey|generatedBytes|sourcePath/i);
  });

  test("scores once per round and finishes after three answers", async () => {
    const { service, store } = setup();
    const { id } = await service.createChallenge();
    await settle();

    for (let round = 0; round < 3; round += 1) {
      const challenge = store.get(id)!;
      const correct = challenge.questions[round].correctOptionId;
      const result = service.submitAnswer(id, correct);
      expect(result.correct).toBe(true);
      expect(result.passed).toBe(round + 1);
      if (round < 2) expect(result.state).toBe("playing");
    }
    expect(service.getChallengeView(id)).toMatchObject({ state: "finished", passed: 3 });
    expect(() => service.submitAnswer(id, "anything")).toThrow("当前关卡已完成");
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

  test("expires challenges using the store clock", async () => {
    let now = 0;
    const store = new ChallengeStore({ now: () => now, ttlMs: 10 });
    store.set({ id: "gone", createdAt: 0, state: "preparing", currentRound: 0, passed: 0, questions: [] });
    now = 11;
    expect(store.get("gone")).toBeUndefined();
  });
});
