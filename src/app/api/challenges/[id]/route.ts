import { errorResponse } from "@/lib/api-response";
import { challengeService } from "@/lib/server-context";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await params;
    return Response.json(challengeService.getChallengeView(id));
  } catch (error) {
    return errorResponse(error);
  }
}
