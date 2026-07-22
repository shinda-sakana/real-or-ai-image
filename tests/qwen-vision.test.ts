// @vitest-environment node
import { describe, expect, test, vi } from "vitest";
import { analyzeImagePair, parseVisualClueAnalysis } from "@/lib/qwen-vision";

describe("parseVisualClueAnalysis", () => {
  test("cleans markdown and numbered clue prefixes", () => {
    expect(parseVisualClueAnalysis({
      summary: " **AI 图的局部细节不够自然。** ",
      clues: ["1. **边缘出现粘连。**", "- 反光方向与光源不一致。"],
    })).toEqual({
      summary: "AI 图的局部细节不够自然。",
      clues: ["边缘出现粘连。", "反光方向与光源不一致。"],
    });
  });

  test.each([
    ["invalid json", "not-json"],
    ["empty summary", { summary: "", clues: ["a", "b"] }],
    ["too few clues", { summary: "summary", clues: ["a"] }],
    ["too many clues", { summary: "summary", clues: ["a", "b", "c", "d"] }],
  ])("rejects %s", (_name, value) => {
    expect(() => parseVisualClueAnalysis(value)).toThrow("视觉解析结果无效");
  });
});

describe("analyzeImagePair", () => {
  test("sends two base64 images to qwen3.6-flash and parses JSON output", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ summary: "细节有差异。", clues: ["边缘不连续。", "纹理重复。"] }) } }],
    }), { status: 200, headers: { "content-type": "application/json" } }));

    const result = await analyzeImagePair({
      sourceBytes: new Uint8Array([1, 2]),
      generatedBytes: new Uint8Array([3, 4]),
      apiKey: "sk-test",
      fetchImpl,
    });
    const [url, init] = fetchImpl.mock.calls[0];
    const body = JSON.parse(String(init.body));

    expect(url).toBe("https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions");
    expect(body.model).toBe("qwen3.6-flash");
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages[0].content.filter((item: { type: string }) => item.type === "image_url")).toHaveLength(2);
    expect(body.messages[0].content[0].image_url.url).toMatch(/^data:image\/jpeg;base64,/);
    expect(body.messages[0].content[1].image_url.url).toMatch(/^data:image\/png;base64,/);
    expect(result.clues).toHaveLength(2);
  });

  test("requires an API key", async () => {
    await expect(analyzeImagePair({ sourceBytes: new Uint8Array(), generatedBytes: new Uint8Array(), apiKey: "" }))
      .rejects.toMatchObject({ code: "CONFIG_MISSING" });
  });

  test("maps provider and abort failures", async () => {
    const provider = vi.fn().mockResolvedValue(new Response("{}", { status: 500 }));
    await expect(analyzeImagePair({ sourceBytes: new Uint8Array(), generatedBytes: new Uint8Array(), apiKey: "x", fetchImpl: provider }))
      .rejects.toMatchObject({ code: "ANALYSIS_FAILED" });

    const aborted = vi.fn().mockRejectedValue(new DOMException("aborted", "AbortError"));
    await expect(analyzeImagePair({ sourceBytes: new Uint8Array(), generatedBytes: new Uint8Array(), apiKey: "x", fetchImpl: aborted }))
      .rejects.toMatchObject({ code: "ANALYSIS_TIMEOUT" });
  });
});
