import { errorResponse } from "@/lib/api-response";
import { challengeService } from "@/lib/server-context";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await params;
    return Response.json(await challengeService.retryChallenge(id));
  } catch (error) {
    return errorResponse(error);
  }
}
