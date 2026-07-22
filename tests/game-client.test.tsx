import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { GameClient } from "@/app/game-client";

const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json" },
});

const question = (round: number) => ({
  round,
  options: [
    { id: `left-${round}`, url: `/left-${round}.jpg` },
    { id: `right-${round}`, url: `/right-${round}.jpg` },
  ],
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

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

  test("runs three rounds and shows only the compact pass result", async () => {
    const views = [
      { id: "challenge-1", state: "ready", progress: { completed: 3, failed: 0, total: 3 }, passed: 0, total: 3, question: question(1) },
      { id: "challenge-1", state: "playing", progress: { completed: 3, failed: 0, total: 3 }, passed: 1, total: 3, question: question(2), correct: true },
      { id: "challenge-1", state: "playing", progress: { completed: 3, failed: 0, total: 3 }, passed: 2, total: 3, question: question(3), correct: true },
      { id: "challenge-1", state: "finished", progress: { completed: 3, failed: 0, total: 3 }, passed: 2, total: 3, correct: false },
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/challenges" && init?.method === "POST") return response({ id: "challenge-1" }, 202);
      if (url.endsWith("/answer")) return response(views.shift());
      return response(views.shift());
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<GameClient />);

    fireEvent.click(screen.getByRole("button", { name: "领取题目" }));
    fireEvent.click(await screen.findByRole("button", { name: "开始挑战" }));

    for (let round = 1; round <= 3; round += 1) {
      expect(await screen.findByText(`第 ${round} 关`)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "选择图片 1" }));
    }

    expect(await screen.findByRole("heading", { name: "通过关卡 2/3" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "再来一次" })).toBeInTheDocument();
  });
});
