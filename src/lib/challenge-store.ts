import type { InternalChallenge } from "./challenge-types";

interface StoreOptions {
  now?: () => number;
  ttlMs?: number;
}

export class ChallengeStore {
  private readonly challenges = new Map<string, InternalChallenge>();
  private readonly now: () => number;
  private readonly ttlMs: number;

  constructor({ now = Date.now, ttlMs = 30 * 60_000 }: StoreOptions = {}) {
    this.now = now;
    this.ttlMs = ttlMs;
  }

  set(challenge: InternalChallenge): void {
    this.challenges.set(challenge.id, challenge);
  }

  get(id: string): InternalChallenge | undefined {
    const challenge = this.challenges.get(id);
    if (!challenge) return undefined;
    if (this.now() - challenge.createdAt > this.ttlMs) {
      this.challenges.delete(id);
      return undefined;
    }
    return challenge;
  }

  deleteExpired(): void {
    for (const id of this.challenges.keys()) this.get(id);
  }
}
