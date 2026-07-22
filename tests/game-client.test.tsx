import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { GameClient } from "@/app/game-client";

const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json" },
});
const question = (round: number) => ({
  round,
  options: [
    { id: `left-${round}`, url: `/left-${round}.jpg` },
    { id: `right-${round}`, url: `/right-${round}.jpg` },
  ],
});
const revealed = (round: number, passed: number, correct: boolean) => ({
  id: "challenge-1", state: "revealed", progress: { completed: 3, failed: 0, total: 3 }, passed, total: 3,
  question: question(round),
  reveal: {
    correct, aiOptionId: `left-${round}`, summary: "AI 图的局部细节不自然。",
    clues: ["边缘出现不连续和粘连。", "局部纹理存在机械重复。"],
  },
});

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("GameClient", () => {
  test("does not show the start action before all images are ready", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ id: "challenge-1" }, 202))
      .mockResolvedValueOnce(response({ id: "challenge-1", state: "preparing", progress: { completed: 1, failed: 0, total: 3 }, passed: 0, total: 3 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<GameClient />);
    fireEvent.click(screen.getByRole("button", { name: "领取题目" }));
    expect(await screen.findByText("正在准备 1/3 组图片")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "开始挑战" })).not.toBeInTheDocument();
  });

  test("reveals clues after each answer and advances only on demand", async () => {
    const ready = { id: "challenge-1", state: "ready", progress: { completed: 3, failed: 0, total: 3 }, passed: 0, total: 3, question: question(1) };
    const answers = [revealed(1, 1, true), revealed(2, 2, true), revealed(3, 2, false)];
    const nextViews = [
      { ...ready, state: "playing", passed: 1, question: question(2) },
      { ...ready, state: "playing", passed: 2, question: question(3) },
      { id: "challenge-1", state: "finished", progress: ready.progress, passed: 2, total: 3 },
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/challenges" && init?.method === "POST") return response({ id: "challenge-1" }, 202);
      if (url.endsWith("/answer")) return response(answers.shift());
      if (url.endsWith("/next")) return response(nextViews.shift());
      return response(ready);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<GameClient />);

    fireEvent.click(screen.getByRole("button", { name: "领取题目" }));
    fireEvent.click(await screen.findByRole("button", { name: "开始挑战" }));
    for (let round = 1; round <= 3; round += 1) {
      expect(await screen.findByText(`第 ${round} 关`)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "选择图片 1" }));
      expect(await screen.findByText(round === 3 ? "判断错误" : "判断正确")).toBeInTheDocument();
      expect(screen.getByText("AI 生成")).toBeInTheDocument();
      expect(screen.getByText("边缘出现不连续和粘连。")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: round === 3 ? "查看结果" : "下一关" }));
    }
    expect(await screen.findByRole("heading", { name: "通过关卡 2/3" })).toBeInTheDocument();
  });
});
