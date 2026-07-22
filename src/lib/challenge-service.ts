import path from "node:path";
import type { GalleryItem } from "./gallery";
import { pickGalleryItems } from "./gallery";
import type {
  AnswerResult,
  InternalChallenge,
  InternalOption,
  InternalQuestion,
  PublicChallengeView,
} from "./challenge-types";
import { ChallengeStore } from "./challenge-store";

interface ChallengeServiceOptions {
  store: ChallengeStore;
  loadGallery: () => Promise<GalleryItem[]>;
  generateImage: (description: string) => Promise<Uint8Array>;
  random?: () => number;
  createId?: () => string;
  now?: () => number;
}

export type ChallengeAsset =
  | { kind: "file"; path: string }
  | { kind: "bytes"; bytes: Uint8Array };

export class ChallengeService {
  private readonly random: () => number;
  private readonly createId: () => string;
  private readonly now: () => number;

  constructor(private readonly dependencies: ChallengeServiceOptions) {
    this.random = dependencies.random ?? Math.random;
    this.createId = dependencies.createId ?? (() => crypto.randomUUID());
    this.now = dependencies.now ?? Date.now;
  }

  async createChallenge(): Promise<{ id: string }> {
    const selected = pickGalleryItems(await this.dependencies.loadGallery(), 3, this.random);
    const challenge: InternalChallenge = {
      id: this.createId(),
      createdAt: this.now(),
      state: "preparing",
      currentRound: 0,
      passed: 0,
      questions: selected.map((gallery) => this.createQuestion(gallery)),
    };
    this.dependencies.store.set(challenge);
    void this.generatePending(challenge);
    return { id: challenge.id };
  }

  getChallengeView(id: string): PublicChallengeView {
    return this.toPublicView(this.requireChallenge(id));
  }

  submitAnswer(id: string, optionId: string): AnswerResult {
    const challenge = this.requireChallenge(id);
    if (challenge.state === "finished") throw new Error("当前关卡已完成");
    if (challenge.state !== "ready" && challenge.state !== "playing") throw new Error("挑战尚未准备完成");

    const question = challenge.questions[challenge.currentRound];
    if (!question || question.answered) throw new Error("当前关卡已完成");
    if (!question.options.some((option) => option.id === optionId)) throw new Error("无效的图片选项");

    question.answered = true;
    const correct = optionId === question.correctOptionId;
    if (correct) challenge.passed += 1;
    challenge.currentRound += 1;
    challenge.state = challenge.currentRound >= 3 ? "finished" : "playing";
    return { ...this.toPublicView(challenge), correct };
  }

  async retryChallenge(id: string): Promise<PublicChallengeView> {
    const challenge = this.requireChallenge(id);
    for (const question of challenge.questions) {
      if (question.generationState === "error") question.generationState = "pending";
    }
    challenge.state = "preparing";
    await this.generatePending(challenge);
    return this.toPublicView(challenge);
  }

  getAsset(challengeId: string, optionId: string): ChallengeAsset {
    const challenge = this.requireChallenge(challengeId);
    const question = challenge.questions.find((candidate) => candidate.options.some((option) => option.id === optionId));
    const option = question?.options.find((candidate) => candidate.id === optionId);
    if (!question || !option || question.generationState !== "ready") throw new Error("图片不存在");
    if (option.kind === "source") {
      return { kind: "file", path: path.join(process.cwd(), "public", question.gallery.image.replace(/^\//, "")) };
    }
    if (!question.generatedBytes) throw new Error("图片不存在");
    return { kind: "bytes", bytes: question.generatedBytes };
  }

  private createQuestion(gallery: GalleryItem): InternalQuestion {
    const source: InternalOption = { id: this.createId(), kind: "source" };
    const generated: InternalOption = { id: this.createId(), kind: "generated" };
    const options = this.random() < 0.5 ? [generated, source] : [source, generated];
    return {
      id: this.createId(),
      gallery,
      generationState: "pending",
      options,
      correctOptionId: generated.id,
      answered: false,
    };
  }

  private async generatePending(challenge: InternalChallenge): Promise<void> {
    const pending = challenge.questions.filter((question) => question.generationState === "pending");
    await Promise.all(pending.map(async (question) => {
      try {
        question.generatedBytes = await this.dependencies.generateImage(question.gallery.description);
        question.generationState = "ready";
      } catch {
        question.generationState = "error";
      }
    }));
    const failed = challenge.questions.some((question) => question.generationState === "error");
    const complete = challenge.questions.every((question) => question.generationState !== "pending");
    if (complete) challenge.state = failed ? "error" : "ready";
  }

  private requireChallenge(id: string): InternalChallenge {
    const challenge = this.dependencies.store.get(id);
    if (!challenge) throw new Error("挑战不存在或已失效");
    return challenge;
  }

  private toPublicView(challenge: InternalChallenge): PublicChallengeView {
    const completed = challenge.questions.filter((question) => question.generationState === "ready").length;
    const failed = challenge.questions.filter((question) => question.generationState === "error").length;
    const question = challenge.state === "ready" || challenge.state === "playing"
      ? challenge.questions[challenge.currentRound]
      : undefined;
    return {
      id: challenge.id,
      state: challenge.state,
      progress: { completed, failed, total: 3 },
      passed: challenge.passed,
      total: 3,
      question: question ? {
        round: challenge.currentRound + 1,
        options: question.options.map((option) => ({
          id: option.id,
          url: `/api/assets/${challenge.id}/${option.id}`,
        })),
      } : undefined,
    };
  }
}
