import { readFile } from "node:fs/promises";
import { errorResponse } from "@/lib/api-response";
import { challengeService } from "@/lib/server-context";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ challengeId: string; optionId: string }> },
): Promise<Response> {
  try {
    const { challengeId, optionId } = await params;
    const asset = challengeService.getAsset(challengeId, optionId);
    const bytes = asset.kind === "file" ? await readFile(asset.path) : Buffer.from(asset.bytes);
    return new Response(bytes, {
      headers: {
        "Content-Type": asset.kind === "file" ? "image/jpeg" : "image/png",
        "Cache-Control": "private, max-age=600",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
