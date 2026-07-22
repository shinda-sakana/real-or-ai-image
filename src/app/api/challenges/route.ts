import { challengeService } from "@/lib/server-context";

export async function POST(): Promise<Response> {
  if (!process.env.DASHSCOPE_API_KEY?.trim()) {
    return Response.json(
      { error: "尚未配置图片生成服务", code: "CONFIG_MISSING" },
      { status: 503 },
    );
  }
  try {
    return Response.json(await challengeService.createChallenge(), { status: 202 });
  } catch {
    return Response.json({ error: "无法创建挑战", code: "CREATE_FAILED" }, { status: 500 });
  }
}
