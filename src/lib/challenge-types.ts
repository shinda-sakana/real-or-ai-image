import type { GalleryItem } from "./gallery";

export type ChallengeState = "preparing" | "ready" | "playing" | "revealed" | "finished" | "error";
export type QuestionGenerationState = "pending" | "ready" | "error";
export type QuestionAnalysisState = "pending" | "ready" | "error";

export interface InternalOption {
  id: string;
  kind: "source" | "generated";
}

export interface InternalQuestion {
  id: string;
  gallery: GalleryItem;
  generationState: QuestionGenerationState;
  generatedBytes?: Uint8Array;
  analysisState: QuestionAnalysisState;
  analysis?: { summary: string; clues: string[] };
  options: InternalOption[];
  correctOptionId: string;
  answered: boolean;
  answerCorrect?: boolean;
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
  reveal?: {
    correct: boolean;
    aiOptionId: string;
    summary: string;
    clues: string[];
  };
}

export interface AnswerResult extends PublicChallengeView {
  correct: boolean;
}
