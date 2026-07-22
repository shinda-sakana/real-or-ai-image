import { expect, test } from "@playwright/test";

const question = (round: number) => ({
  round,
  options: [
    { id: `left-${round}`, url: `/mock-image-${round}-1.svg` },
    { id: `right-${round}`, url: `/mock-image-${round}-2.svg` },
  ],
});

test("completes the three-round challenge", async ({ page }) => {
  let answer = 0;
  await page.route("**/mock-image-*.svg", (route) => route.fulfill({
    contentType: "image/svg+xml",
    body: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="100%" height="100%" fill="#23332d"/></svg>`,
  }));
  await page.route("**/api/challenges", (route) => route.fulfill({ status: 202, contentType: "application/json", body: JSON.stringify({ id: "e2e" }) }));
  await page.route("**/api/challenges/e2e", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ id: "e2e", state: "ready", progress: { completed: 3, failed: 0, total: 3 }, passed: 0, total: 3, question: question(1) }),
  }));
  await page.route("**/api/challenges/e2e/answer", (route) => {
    answer += 1;
    const finished = answer === 3;
    return route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        id: "e2e",
        state: finished ? "finished" : "playing",
        progress: { completed: 3, failed: 0, total: 3 },
        passed: answer === 3 ? 2 : answer,
        total: 3,
        question: finished ? undefined : question(answer + 1),
      }),
    });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "真假鉴定局" })).toBeVisible();
  await page.getByRole("button", { name: "领取题目" }).click();
  await page.getByRole("button", { name: "开始挑战" }).click();
  for (let round = 1; round <= 3; round += 1) {
    await expect(page.getByText(`第 ${round} 关`, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "选择图片 1" }).click();
  }
  await expect(page.getByRole("heading", { name: "通过关卡 2/3" })).toBeVisible();
  await expect(page.getByRole("button", { name: "再来一次" })).toBeVisible();
});
