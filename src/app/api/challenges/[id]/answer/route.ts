import { errorResponse } from "@/lib/api-response";
import { challengeService } from "@/lib/server-context";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const body = await request.json() as { optionId?: unknown };
    if (typeof body.optionId !== "string" || !body.optionId) {
      return Response.json({ error: "请选择一张图片", code: "INVALID_INPUT" }, { status: 400 });
    }
    const { id } = await params;
    return Response.json(challengeService.submitAnswer(id, body.optionId));
  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json({ error: "请求格式无效", code: "INVALID_INPUT" }, { status: 400 });
    }
    return errorResponse(error);
  }
}
