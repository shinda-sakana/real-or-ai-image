export function errorResponse(error: unknown): Response {
  const message = error instanceof Error ? error.message : "服务器暂时无法处理请求";
  if (message.includes("不存在") || message.includes("失效") || message.includes("图片不存在")) {
    return Response.json({ error: message, code: "NOT_FOUND" }, { status: 404 });
  }
  if (message.includes("尚未") || message.includes("无效") || message.includes("已完成")) {
    return Response.json({ error: message, code: "INVALID_STATE" }, { status: 409 });
  }
  return Response.json({ error: "服务器暂时无法处理请求", code: "INTERNAL_ERROR" }, { status: 500 });
}
