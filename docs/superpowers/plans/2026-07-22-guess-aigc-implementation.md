# AIGC 真假图片三关挑战 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个可本地运行的三关网页挑战，从本地真实照片图库随机抽题，并通过北京地域阿里云百炼 `qwen-image-2.0` 生成同主题 AI 图片供用户判断。

**Architecture:** 使用 Next.js App Router 全栈单体。领域逻辑拆分为图库、生成适配器、挑战仓库和挑战服务；Route Handlers 只做输入输出转换，React 页面通过轮询驱动准备与答题状态。挑战答案与百炼密钥始终停留在服务端。

**Tech Stack:** Next.js、React、TypeScript、Vitest、Testing Library、Playwright、阿里云百炼 HTTP API。

## Global Constraints

- 固定三关，单次抽题不得重复。
- 使用中国内地（北京）地域百炼 API，模型为 `qwen-image-2.0`，环境变量为 `DASHSCOPE_API_KEY`。
- 每题只生成一张图片；真实照片不发送给模型。
- 首版不使用数据库、账号、排行榜或历史记录。
- 最终结果只显示“通过关卡 x/3”和“再来一次”。
- API 响应和客户端资源名不得包含可泄露答案的 `real`、`ai` 类型标记。

---

## File Map

- `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `playwright.config.ts`: 工程、测试与构建配置。
- `src/app/page.tsx`, `src/app/game-client.tsx`, `src/app/globals.css`: 单页挑战界面、状态机与响应式视觉。
- `src/app/api/challenges/route.ts`: 创建挑战。
- `src/app/api/challenges/[id]/route.ts`: 查询准备状态。
- `src/app/api/challenges/[id]/answer/route.ts`: 提交答案。
- `src/app/api/challenges/[id]/retry/route.ts`: 重试失败生成项。
- `src/app/api/assets/[challengeId]/[optionId]/route.ts`: 用不透明 ID 输出题图。
- `src/lib/gallery.ts`: 图库读取、校验与不重复抽样。
- `src/lib/qwen-image.ts`: 百炼图片生成、轮询与下载适配器。
- `src/lib/challenge-types.ts`: 内部状态与公开 DTO 类型。
- `src/lib/challenge-store.ts`: 内存仓库和过期清理。
- `src/lib/challenge-service.ts`: 创建、准备、答题、重试业务逻辑。
- `gallery/manifest.json`, `public/gallery/*`, `public/gallery/CREDITS.md`: 内置真实照片、描述和授权来源。
- `tests/*.test.ts`, `tests/*.test.tsx`, `e2e/challenge.spec.ts`: 领域、接口、界面和端到端测试。

### Task 1: Scaffold the tested Next.js application

**Files:** Create `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `vitest.setup.ts`, `playwright.config.ts`, `.gitignore`, `.env.example`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `tests/smoke.test.tsx`.

**Interfaces:** Produces a `npm run dev`, `npm test`, `npm run test:e2e`, and `npm run build` project baseline.

- [ ] Write `tests/smoke.test.tsx` asserting the rendered page contains `真假鉴定局` and `领取题目`.
- [ ] Run `npm test -- tests/smoke.test.tsx` and verify it fails because the app is not scaffolded.
- [ ] Add exact scripts: `dev: next dev`, `build: next build`, `start: next start`, `test: vitest run`, `test:e2e: playwright test`; install Next.js, React, TypeScript, Vitest, jsdom, Testing Library, Playwright, and required type packages.
- [ ] Implement the root layout and a minimal server page that renders the title and button.
- [ ] Run the smoke test and `npm run build`; expect both to pass.
- [ ] Commit with `feat: scaffold challenge application`.

### Task 2: Add and validate the local photo gallery

**Files:** Create `gallery/manifest.json`, `public/gallery/CREDITS.md`, at least six `public/gallery/*.jpg` files, `src/lib/gallery.ts`, `tests/gallery.test.ts`.

**Interfaces:** Produce `GalleryItem`, `loadGallery(): Promise<GalleryItem[]>`, `validateGallery(items, publicRoot): string[]`, and `pickGalleryItems(items, count, random?): GalleryItem[]`.

- [ ] Write failing tests proving IDs must be unique, descriptions and image files must exist, fewer than three valid entries are rejected, and seeded selection returns three unique entries.
- [ ] Run `npm test -- tests/gallery.test.ts`; expect missing-module failure.
- [ ] Add six distributable real photographs from public-domain or permissively licensed sources; record each source URL and license in `CREDITS.md`, and add matching descriptions to the manifest.
- [ ] Implement manifest parsing, validation, and Fisher–Yates sampling with injectable randomness.
- [ ] Run the gallery tests; expect all cases to pass.
- [ ] Commit with `feat: add validated local photo gallery`.

### Task 3: Implement the Qwen image-generation adapter

**Files:** Create `src/lib/qwen-image.ts`, `tests/qwen-image.test.ts`.

**Interfaces:** Produce `buildPhotorealPrompt(description): string` and `generateQwenImage({ description, apiKey, fetchImpl, signal }): Promise<Uint8Array>`. The adapter calls the Beijing Model Studio endpoint with model `qwen-image-2.0`, requests one image, follows the documented synchronous or task-polling result shape, and downloads the returned temporary URL.

- [ ] Write failing tests for prompt composition, missing API key, request model/count, successful image download, provider failure, and timeout/abort behavior using a fake `fetchImpl`.
- [ ] Run `npm test -- tests/qwen-image.test.ts`; expect missing-module failure.
- [ ] Implement the adapter with `DASHSCOPE_API_KEY` server-side only, one output image, no input image, a bounded timeout, and errors mapped to stable codes `CONFIG_MISSING`, `GENERATION_FAILED`, and `GENERATION_TIMEOUT`.
- [ ] Run the adapter tests; expect all cases to pass without making network calls.
- [ ] Commit with `feat: integrate Qwen image generation`.

### Task 4: Build the challenge domain and in-memory lifecycle

**Files:** Create `src/lib/challenge-types.ts`, `src/lib/challenge-store.ts`, `src/lib/challenge-service.ts`, `tests/challenge-service.test.ts`.

**Interfaces:** Produce `createChallenge()`, `getChallengeView(id)`, `submitAnswer(id, optionId)`, `retryChallenge(id)`, and an in-memory `ChallengeStore` with TTL cleanup. Public views expose only opaque option IDs and asset URLs.

- [ ] Write failing tests for three unique questions, parallel generation progress, stable opaque IDs, randomized option order, answer scoring, three-round completion, duplicate-answer rejection, expiration, and retrying only failed items.
- [ ] Run `npm test -- tests/challenge-service.test.ts`; expect missing-module failure.
- [ ] Define separate internal and public types so answer mappings cannot be serialized accidentally.
- [ ] Implement the store and service with dependency injection for gallery, generator, clock, ID generator, and randomness.
- [ ] Run the service tests; expect all cases to pass.
- [ ] Commit with `feat: add three-round challenge lifecycle`.

### Task 5: Expose secure Route Handlers and opaque image assets

**Files:** Create `src/app/api/challenges/route.ts`, `src/app/api/challenges/[id]/route.ts`, `src/app/api/challenges/[id]/answer/route.ts`, `src/app/api/challenges/[id]/retry/route.ts`, `src/app/api/assets/[challengeId]/[optionId]/route.ts`, `src/lib/server-context.ts`, `tests/challenge-routes.test.ts`.

**Interfaces:** `POST /api/challenges`, `GET /api/challenges/:id`, `POST /api/challenges/:id/answer`, `POST /api/challenges/:id/retry`, and `GET /api/assets/:challengeId/:optionId` return stable JSON/image responses without answer metadata.

- [ ] Write failing handler tests for success, invalid JSON, missing challenge, expired challenge, invalid state, duplicate submission, missing API key, and non-existent option assets.
- [ ] Run `npm test -- tests/challenge-routes.test.ts`; expect missing-module failure.
- [ ] Implement one shared server context and error-to-status mapping; never place the source photo path or generated cache filename in public JSON.
- [ ] Implement the asset route with challenge ownership checks and correct image content type.
- [ ] Run route tests and grep serialized fixtures for `real|ai|answerKey`; expect no answer leaks.
- [ ] Commit with `feat: expose secure challenge API`.

### Task 6: Implement the polished responsive game flow

**Files:** Modify `src/app/page.tsx`, `src/app/globals.css`; create `src/app/game-client.tsx`, `tests/game-client.test.tsx`.

**Interfaces:** The client consumes the public challenge DTOs, polls while preparing, and renders `idle`, `preparing`, `ready`, `playing`, `finished`, and `error` states.

- [ ] Write failing component tests for领取题目、准备进度、准备完成后才显示开始、选项锁定、三关推进、最终文案、再来一次、失效提示和局部重试。
- [ ] Run `npm test -- tests/game-client.test.tsx`; expect failure against the minimal page.
- [ ] Implement the state-driven client with abortable polling and disabled controls during requests.
- [ ] Implement the dark “真假鉴定实验室” visual system, equal desktop cards, stacked mobile cards, visible keyboard focus, reduced-motion support, loading skeletons, and image reload UI.
- [ ] Run component tests and `npm run build`; expect both to pass.
- [ ] Commit with `feat: build responsive three-round experience`.

### Task 7: End-to-end verification and operator documentation

**Files:** Create `e2e/challenge.spec.ts`, `README.md`; modify `.env.example` if the verified Qwen endpoint requires an additional Beijing workspace variable.

**Interfaces:** README provides exact install, key configuration, gallery extension, test, build, and run commands.

- [ ] Add an E2E test with mocked challenge APIs covering领取、准备、开始、三次作答、`通过关卡 2/3` and再来一次 at desktop and mobile widths.
- [ ] Run `npm run test:e2e`; expect failure until selectors and mock contract match the UI.
- [ ] Align accessible names and API fixtures, then rerun until the E2E suite passes.
- [ ] Write README instructions using `.env.local` with `DASHSCOPE_API_KEY`, explain Beijing-region key requirements, image-generation cost behavior, memory-only challenge expiration, and photo-credit maintenance.
- [ ] Run `npm test`, `npm run test:e2e`, and `npm run build`; all must exit 0.
- [ ] Run `git status --short` and review the final diff for credentials, generated caches, answer leaks, and unrelated files.
- [ ] Commit with `docs: add setup and verification guide`.

