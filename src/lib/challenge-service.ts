import path from "node:path";
import type { GalleryItem } from "./gallery";
import { pickGalleryItems } from "./gallery";
import type { AnswerResult, InternalChallenge, InternalOption, InternalQuestion, PublicChallengeView } from "./challenge-types";
import { ChallengeStore } from "./challenge-store";
import type { VisualClueAnalysis } from "./qwen-vision";

interface ChallengeServiceOptions {
  store: ChallengeStore;
  loadGallery: () => Promise<GalleryItem[]>;
  generateImage: (description: string) => Promise<Uint8Array>;
  loadSourceImage: (gallery: GalleryItem) => Promise<Uint8Array>;
  analyzeImages: (sourceBytes: Uint8Array, generatedBytes: Uint8Array) => Promise<VisualClueAnalysis>;
  random?: () => number;
  createId?: () => string;
  now?: () => number;
}

export type ChallengeAsset = { kind: "file"; path: string } | { kind: "bytes"; bytes: Uint8Array };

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
      id: this.createId(), createdAt: this.now(), state: "preparing", currentRound: 0, passed: 0,
      questions: selected.map((gallery) => this.createQuestion(gallery)),
    };
    this.dependencies.store.set(challenge);
    void this.preparePending(challenge);
    return { id: challenge.id };
  }

  getChallengeView(id: string): PublicChallengeView {
    return this.toPublicView(this.requireChallenge(id));
  }

  submitAnswer(id: string, optionId: string): AnswerResult {
    const challenge = this.requireChallenge(id);
    if (challenge.state === "revealed" || challenge.state === "finished") throw new Error("当前关卡已完成");
    if (challenge.state !== "ready" && challenge.state !== "playing") throw new Error("挑战尚未准备完成");
    const question = challenge.questions[challenge.currentRound];
    if (!question || question.answered) throw new Error("当前关卡已完成");
    if (!question.options.some((option) => option.id === optionId)) throw new Error("无效的图片选项");

    question.answered = true;
    question.answerCorrect = optionId === question.correctOptionId;
    if (question.answerCorrect) challenge.passed += 1;
    challenge.state = "revealed";
    return { ...this.toPublicView(challenge), correct: question.answerCorrect };
  }

  continueChallenge(id: string): PublicChallengeView {
    const challenge = this.requireChallenge(id);
    if (challenge.state !== "revealed") throw new Error("当前关卡尚未揭晓");
    if (challenge.currentRound >= 2) challenge.state = "finished";
    else {
      challenge.currentRound += 1;
      challenge.state = "playing";
    }
    return this.toPublicView(challenge);
  }

  async retryChallenge(id: string): Promise<PublicChallengeView> {
    const challenge = this.requireChallenge(id);
    for (const question of challenge.questions) {
      if (question.generationState === "error") {
        question.generationState = "pending";
        question.analysisState = "pending";
      } else if (question.analysisState === "error") question.analysisState = "pending";
    }
    challenge.state = "preparing";
    await this.preparePending(challenge);
    return this.toPublicView(challenge);
  }

  getAsset(challengeId: string, optionId: string): ChallengeAsset {
    const challenge = this.requireChallenge(challengeId);
    const question = challenge.questions.find((candidate) => candidate.options.some((option) => option.id === optionId));
    const option = question?.options.find((candidate) => candidate.id === optionId);
    if (!question || !option || question.generationState !== "ready") throw new Error("图片不存在");
    if (option.kind === "source") return { kind: "file", path: path.join(process.cwd(), "public", question.gallery.image.replace(/^\//, "")) };
    if (!question.generatedBytes) throw new Error("图片不存在");
    return { kind: "bytes", bytes: question.generatedBytes };
  }

  private createQuestion(gallery: GalleryItem): InternalQuestion {
    const source: InternalOption = { id: this.createId(), kind: "source" };
    const generated: InternalOption = { id: this.createId(), kind: "generated" };
    return {
      id: this.createId(), gallery, generationState: "pending", analysisState: "pending",
      options: this.random() < 0.5 ? [generated, source] : [source, generated],
      correctOptionId: generated.id, answered: false,
    };
  }

  private async preparePending(challenge: InternalChallenge): Promise<void> {
    const pending = challenge.questions.filter((question) => question.generationState === "pending" || question.analysisState === "pending");
    await Promise.all(pending.map(async (question) => {
      try {
        if (question.generationState === "pending") {
          question.generatedBytes = await this.dependencies.generateImage(question.gallery.description);
          question.generationState = "ready";
        }
        if (question.analysisState === "pending" && question.generatedBytes) {
          const sourceBytes = await this.dependencies.loadSourceImage(question.gallery);
          question.analysis = await this.dependencies.analyzeImages(sourceBytes, question.generatedBytes);
          question.analysisState = "ready";
        }
      } catch {
        if (question.generationState !== "ready") {
          question.generationState = "error";
          question.analysisState = "error";
        }
        else question.analysisState = "error";
      }
    }));
    const failed = challenge.questions.some((question) => question.generationState === "error" || question.analysisState === "error");
    const complete = challenge.questions.every((question) => question.generationState !== "pending" && question.analysisState !== "pending");
    if (complete) challenge.state = failed ? "error" : "ready";
  }

  private requireChallenge(id: string): InternalChallenge {
    const challenge = this.dependencies.store.get(id);
    if (!challenge) throw new Error("挑战不存在或已失效");
    return challenge;
  }

  private toPublicView(challenge: InternalChallenge): PublicChallengeView {
    const completed = challenge.questions.filter((question) => question.generationState === "ready" && question.analysisState === "ready").length;
    const failed = challenge.questions.filter((question) => question.generationState === "error" || question.analysisState === "error").length;
    const question = ["ready", "playing", "revealed"].includes(challenge.state) ? challenge.questions[challenge.currentRound] : undefined;
    const reveal = challenge.state === "revealed" && question?.analysis && question.answerCorrect !== undefined
      ? { correct: question.answerCorrect, aiOptionId: question.correctOptionId, summary: question.analysis.summary, clues: question.analysis.clues }
      : undefined;
    return {
      id: challenge.id, state: challenge.state, progress: { completed, failed, total: 3 }, passed: challenge.passed, total: 3,
      question: question ? {
        round: challenge.currentRound + 1,
        options: question.options.map((option) => ({ id: option.id, url: `/api/assets/${challenge.id}/${option.id}` })),
      } : undefined,
      reveal,
    };
  }
}
