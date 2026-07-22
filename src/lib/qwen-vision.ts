const VISION_ENDPOINT = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";

export interface VisualClueAnalysis {
  summary: string;
  clues: string[];
}

export type QwenVisionErrorCode = "CONFIG_MISSING" | "ANALYSIS_FAILED" | "ANALYSIS_TIMEOUT";

export class QwenVisionError extends Error {
  constructor(public readonly code: QwenVisionErrorCode, message: string) {
    super(message);
    this.name = "QwenVisionError";
  }
}

const cleanText = (value: string, maxLength: number) => value
  .replace(/```(?:json)?/gi, "")
  .replace(/\*\*/g, "")
  .replace(/^\s*(?:[-•]|\d+[.)、])\s*/, "")
  .replace(/\s+/g, " ")
  .trim()
  .slice(0, maxLength);

export function parseVisualClueAnalysis(value: unknown): VisualClueAnalysis {
  try {
    const parsed = typeof value === "string"
      ? JSON.parse(value.replace(/```json|```/gi, "").trim()) as unknown
      : value;
    if (!parsed || typeof parsed !== "object") throw new Error("invalid object");
    const candidate = parsed as { summary?: unknown; clues?: unknown };
    if (typeof candidate.summary !== "string" || !Array.isArray(candidate.clues)) throw new Error("invalid fields");
    const summary = cleanText(candidate.summary, 160);
    const clues = candidate.clues
      .filter((clue): clue is string => typeof clue === "string")
      .map((clue) => cleanText(clue, 220))
      .filter(Boolean);
    if (!summary || clues.length < 2 || clues.length > 3) throw new Error("invalid content");
    return { summary, clues };
  } catch {
    throw new QwenVisionError("ANALYSIS_FAILED", "视觉解析结果无效");
  }
}

interface AnalyzeImagePairOptions {
  sourceBytes: Uint8Array;
  generatedBytes: Uint8Array;
  apiKey: string | undefined;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function analyzeImagePair({
  sourceBytes,
  generatedBytes,
  apiKey,
  fetchImpl = fetch,
  signal,
  timeoutMs = 60_000,
}: AnalyzeImagePairOptions): Promise<VisualClueAnalysis> {
  if (!apiKey?.trim()) throw new QwenVisionError("CONFIG_MISSING", "尚未配置视觉解析服务");
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const requestSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

  try {
    const response = await fetchImpl(VISION_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "qwen3.6-flash",
        messages: [{
          role: "user",
          content: [
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${Buffer.from(sourceBytes).toString("base64")}` } },
            { type: "image_url", image_url: { url: `data:image/png;base64,${Buffer.from(generatedBytes).toString("base64")}` } },
            {
              type: "text",
              text: "图1是真实照片，图2是AI生成图片。请比较两张实际画面，只指出图2中确实可观察、可用于辨识AI生成的具体差异，不要猜测或编造。仅返回JSON：{\"summary\":\"一个简短中文总结\",\"clues\":[\"2至3条中文短句\"]}。",
            },
          ],
        }],
        response_format: { type: "json_object" },
        stream: false,
        enable_thinking: false,
      }),
      signal: requestSignal,
    });
    if (!response.ok) throw new QwenVisionError("ANALYSIS_FAILED", "视觉解析失败，请稍后重试");
    const payload = await response.json() as { choices?: Array<{ message?: { content?: unknown } }> };
    return parseVisualClueAnalysis(payload.choices?.[0]?.message?.content);
  } catch (error) {
    if (error instanceof QwenVisionError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new QwenVisionError("ANALYSIS_TIMEOUT", "视觉解析超时，请重试");
    }
    throw new QwenVisionError("ANALYSIS_FAILED", "视觉解析失败，请稍后重试");
  }
}
