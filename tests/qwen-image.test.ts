// @vitest-environment node
import { describe, expect, test, vi } from "vitest";
import { buildPhotorealPrompt, generateQwenImage, QwenImageError } from "@/lib/qwen-image";

describe("buildPhotorealPrompt", () => {
  test("keeps the subject while adding photographic constraints", () => {
    const prompt = buildPhotorealPrompt("A cup of coffee by a window");
    expect(prompt).toContain("A cup of coffee by a window");
    expect(prompt).toContain("真实摄影");
    expect(prompt).toContain("不要出现文字");
  });
});

describe("generateQwenImage", () => {
  test("requires a server API key", async () => {
    await expect(generateQwenImage({ description: "lake", apiKey: "" })).rejects.toMatchObject({ code: "CONFIG_MISSING" });
  });

  test("requests one qwen-image-2.0 image and downloads it", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        output: { choices: [{ message: { content: [{ image: "https://result.example/image.png" }] } }] },
      }), { status: 200, headers: { "content-type": "application/json" } }))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "image/png" } }));

    const bytes = await generateQwenImage({ description: "lake", apiKey: "sk-test", fetchImpl });
    const request = fetchImpl.mock.calls[0];
    const body = JSON.parse(String(request[1]?.body));

    expect(request[0]).toBe("https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation");
    expect(request[1]?.headers).toMatchObject({ Authorization: "Bearer sk-test" });
    expect(body).toMatchObject({ model: "qwen-image-2.0", parameters: { n: 1, watermark: false } });
    expect([...bytes]).toEqual([1, 2, 3]);
  });

  test("maps provider errors without exposing response internals", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: "Throttling", message: "busy" }), { status: 429 }));
    await expect(generateQwenImage({ description: "lake", apiKey: "sk-test", fetchImpl })).rejects.toEqual(
      expect.objectContaining<QwenImageError>({ code: "GENERATION_FAILED" }),
    );
  });

  test("maps an aborted request to a timeout error", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new DOMException("aborted", "AbortError"));
    await expect(generateQwenImage({ description: "lake", apiKey: "sk-test", fetchImpl })).rejects.toMatchObject({ code: "GENERATION_TIMEOUT" });
  });
});
