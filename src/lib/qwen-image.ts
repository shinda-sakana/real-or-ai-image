const QWEN_ENDPOINT = "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation";

export type QwenImageErrorCode = "CONFIG_MISSING" | "GENERATION_FAILED" | "GENERATION_TIMEOUT";

export class QwenImageError extends Error {
  constructor(public readonly code: QwenImageErrorCode, message: string) {
    super(message);
    this.name = "QwenImageError";
  }
}

export function buildPhotorealPrompt(description: string): string {
  return `${description}\n\n生成一张难以与真实照片区分的真实摄影作品：自然光线，可信的相机曝光和镜头景深，材质细节准确，保留轻微自然瑕疵，不要过度锐化或塑料质感。画面中不要出现文字、水印、边框、拼贴、插画或明显的 AI 生成痕迹。`;
}

interface GenerateQwenImageOptions {
  description: string;
  apiKey: string | undefined;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
}

interface QwenResponse {
  output?: { choices?: Array<{ message?: { content?: Array<{ image?: string }> } }> };
  code?: string;
  message?: string;
}

export async function generateQwenImage({
  description,
  apiKey,
  fetchImpl = fetch,
  signal,
  timeoutMs = 120_000,
}: GenerateQwenImageOptions): Promise<Uint8Array> {
  if (!apiKey?.trim()) throw new QwenImageError("CONFIG_MISSING", "尚未配置图片生成服务");

  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const requestSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

  try {
    const response = await fetchImpl(QWEN_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "qwen-image-2.0",
        input: {
          messages: [{ role: "user", content: [{ text: buildPhotorealPrompt(description) }] }],
        },
        parameters: {
          negative_prompt: "低分辨率，低画质，过度光滑，蜡像感，画面具有AI感，构图混乱，文字，水印，插画",
          prompt_extend: true,
          watermark: false,
          size: "2048*2048",
          n: 1,
        },
      }),
      signal: requestSignal,
    });

    const payload = (await response.json()) as QwenResponse;
    const imageUrl = payload.output?.choices?.[0]?.message?.content?.find((part) => part.image)?.image;
    if (!response.ok || !imageUrl) {
      throw new QwenImageError("GENERATION_FAILED", "图片生成失败，请稍后重试");
    }

    const imageResponse = await fetchImpl(imageUrl, { signal: requestSignal });
    if (!imageResponse.ok) throw new QwenImageError("GENERATION_FAILED", "生成图片下载失败");
    return new Uint8Array(await imageResponse.arrayBuffer());
  } catch (error) {
    if (error instanceof QwenImageError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new QwenImageError("GENERATION_TIMEOUT", "图片生成超时，请重试");
    }
    throw new QwenImageError("GENERATION_FAILED", "图片生成失败，请稍后重试");
  }
}
