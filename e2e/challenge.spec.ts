import { expect, test } from "@playwright/test";

const progress = { completed: 3, failed: 0, total: 3 };
const question = (round: number) => ({
  round,
  options: [
    { id: `left-${round}`, url: `/mock-image-${round}-1.svg` },
    { id: `right-${round}`, url: `/mock-image-${round}-2.svg` },
  ],
});
const reveal = (round: number, passed: number, correct: boolean) => ({
  id: "e2e", state: "revealed", progress, passed, total: 3, question: question(round),
  reveal: {
    correct, aiOptionId: `left-${round}`,
    summary: "AI 图的局部细节不自然。",
    clues: ["边缘出现不连续和粘连。", "局部纹理存在机械重复。"],
  },
});

test("completes three rounds with a clue reveal after every answer", async ({ page }) => {
  let round = 1;
  await page.route("**/mock-image-*.svg", (route) => route.fulfill({
    contentType: "image/svg+xml",
    body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="100%" height="100%" fill="#23332d"/></svg>`,
  }));
  await page.route(/\/api\/challenges$/, (route) => route.fulfill({
    status: 202, contentType: "application/json", body: JSON.stringify({ id: "e2e" }),
  }));
  await page.route(/\/api\/challenges\/e2e$/, (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ id: "e2e", state: "ready", progress, passed: 0, total: 3, question: question(1) }),
  }));
  await page.route("**/api/challenges/e2e/answer", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify(reveal(round, round === 3 ? 2 : round, round < 3)),
  }));
  await page.route("**/api/challenges/e2e/next", (route) => {
    if (round === 3) return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ id: "e2e", state: "finished", progress, passed: 2, total: 3 }),
    });
    round += 1;
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ id: "e2e", state: "playing", progress, passed: round - 1, total: 3, question: question(round) }),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "领取题目" }).click();
  await page.getByRole("button", { name: "开始挑战" }).click();
  for (let expectedRound = 1; expectedRound <= 3; expectedRound += 1) {
    await expect(page.getByText(`第 ${expectedRound} 关`, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "选择图片 1" }).click();
    await expect(page.getByText(expectedRound === 3 ? "判断错误" : "判断正确")).toBeVisible();
    await expect(page.getByText("AI 生成")).toBeVisible();
    await expect(page.getByText("边缘出现不连续和粘连。")).toBeVisible();
    await page.getByRole("button", { name: expectedRound === 3 ? "查看结果" : "下一关" }).click();
  }
  await expect(page.getByRole("heading", { name: "通过关卡 2/3" })).toBeVisible();
});
