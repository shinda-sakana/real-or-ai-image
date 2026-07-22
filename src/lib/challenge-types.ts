import type { GalleryItem } from "./gallery";

export type ChallengeState = "preparing" | "ready" | "playing" | "finished" | "error";
export type QuestionGenerationState = "pending" | "ready" | "error";

export interface InternalOption {
  id: string;
  kind: "source" | "generated";
}

export interface InternalQuestion {
  id: string;
  gallery: GalleryItem;
  generationState: QuestionGenerationState;
  generatedBytes?: Uint8Array;
  options: InternalOption[];
  correctOptionId: string;
  answered: boolean;
}

export interface InternalChallenge {
  id: string;
  createdAt: number;
  state: ChallengeState;
  currentRound: number;
  passed: number;
  questions: InternalQuestion[];
}

export interface PublicOption {
  id: string;
  url: string;
}

export interface PublicChallengeView {
  id: string;
  state: ChallengeState;
  progress: { completed: number; failed: number; total: number };
  passed: number;
  total: 3;
  question?: { round: number; options: PublicOption[] };
}

export interface AnswerResult extends PublicChallengeView {
  correct: boolean;
}
