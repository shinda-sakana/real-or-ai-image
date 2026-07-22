# 逐关谜底与视觉辨识点 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 每题生成完成后由千问视觉模型比较真图与 AI 图，用户作答后逐关展示 AI 图片身份和 2–3 条实际辨识点。

**Architecture:** 新增独立的 Qwen 视觉分析适配器，领域层分别跟踪图片生成与解析状态。答题后挑战停留在 `revealed` 状态，只有新的继续接口可以推进到下一关或最终结果；作答前公开 DTO 不包含任何谜底字段。

**Tech Stack:** Next.js、React、TypeScript、Vitest、Playwright、阿里云百炼 OpenAI 兼容多模态 API。

## Global Constraints

- 视觉模型固定使用北京地域 `qwen3.6-flash`。
- 每题输出一个 summary 和 2–3 条中文辨识点。
- 视觉解析只描述实际可观察差异，不编造不存在的细节。
- 作答前 API 和 DOM 不得包含谜底、正确选项或解析内容。
- 图片生成成功但解析失败时只重试解析，不重新生成图片。
- 第一、二关揭晓后显示“下一关”，第三关显示“查看结果”。

---

### Task 1: Add the Qwen visual-clue adapter

**Files:** Create `src/lib/qwen-vision.ts`, `tests/qwen-vision.test.ts`; modify `.env.example` only if an additional optional endpoint variable is required.

**Interfaces:** Produce `VisualClueAnalysis { summary: string; clues: string[] }`, `parseVisualClueAnalysis(value): VisualClueAnalysis`, and `analyzeImagePair({ sourceBytes, generatedBytes, apiKey, fetchImpl, signal }): Promise<VisualClueAnalysis>`.

- [ ] Write failing tests proving the adapter sends two Base64 images to the Beijing-compatible endpoint with model `qwen3.6-flash`, requests JSON output, cleans Markdown/number prefixes, accepts 2–3 clues, and rejects invalid JSON, empty summaries, invalid clue counts, provider failures, and aborts.
- [ ] Run `npm test -- tests/qwen-vision.test.ts`; expect missing-module failure.
- [ ] Implement prompt construction, Base64 image data URLs, non-streaming JSON request, response extraction, strict parsing, length limits, and stable `CONFIG_MISSING`, `ANALYSIS_FAILED`, `ANALYSIS_TIMEOUT` errors.
- [ ] Run the focused test and full `npm test`; expect all tests to pass.
- [ ] Commit with `feat: add Qwen visual clue analysis`.

### Task 2: Add revealed-state domain flow and analysis retry

**Files:** Modify `src/lib/challenge-types.ts`, `src/lib/challenge-service.ts`, `src/lib/server-context.ts`, `tests/challenge-service.test.ts`.

**Interfaces:** Add `revealed` to `ChallengeState`, analysis state/content to `InternalQuestion`, `reveal` to the public view only when revealed, dependency `analyzeImages(sourceBytes, generatedBytes)`, and method `continueChallenge(id): PublicChallengeView`.

- [ ] Extend failing service tests for parallel generation-then-analysis, preparation progress, `ready/playing → revealed → playing/finished`, refresh-safe reveal data, duplicate answer rejection, invalid continue rejection, pre-answer DTO secrecy, and analysis-only retry.
- [ ] Run `npm test -- tests/challenge-service.test.ts`; verify failures describe the missing revealed flow.
- [ ] Implement source-file byte loading for analysis, independent generation/analysis states, sanitized reveal storage, non-advancing `submitAnswer`, and guarded `continueChallenge`.
- [ ] Run focused tests, full tests, and `npx tsc --noEmit`; expect zero failures.
- [ ] Commit with `feat: add per-round reveal lifecycle`.

### Task 3: Expose the continue API and render clue reveals

**Files:** Create `src/app/api/challenges/[id]/next/route.ts`; modify `src/app/game-client.tsx`, `src/app/globals.css`, `tests/challenge-routes.test.ts`, `tests/game-client.test.tsx`.

**Interfaces:** `POST /api/challenges/:id/next` returns the next playable view or finished result. `GameClient` renders identity badges and a clue dossier only for `revealed` views.

- [ ] Write failing route tests for valid continue and invalid state mapping, plus component tests proving answer reveals identity/clues, does not auto-advance, next advances, and the third reveal uses “查看结果”.
- [ ] Run focused route/component tests; verify they fail against the current API and UI.
- [ ] Implement the next route, revealed screen, true/AI badges, correct/incorrect feedback, numbered clue dossier, disabled request states, and responsive styles.
- [ ] Run focused tests, full tests, TypeScript, and build; expect all to pass.
- [ ] Commit with `feat: reveal visual clues after each answer`.

### Task 4: Update E2E coverage and operator documentation

**Files:** Modify `e2e/challenge.spec.ts`, `README.md`.

**Interfaces:** Desktop and mobile E2E flows include three reveal screens and `/next` calls; README documents the extra three visual-model calls and preparation behavior.

- [ ] Update E2E mocks and assertions so each answer remains on a reveal screen, checks the AI badge and clue text, then clicks “下一关” or “查看结果”.
- [ ] Run `npm run test:e2e`; verify the old auto-advance assumptions fail before updating the UI contract, then pass with the completed contract.
- [ ] Document `qwen3.6-flash`, added cost/latency, Base64 server-side analysis, and analysis-only retry behavior.
- [ ] Run `npm test`, `npm run test:e2e`, `npm run build`, `git diff --check`, and a source scan for pre-answer answer leakage.
- [ ] Commit with `docs: document visual clue reveal flow`.
