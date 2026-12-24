import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getUserFromRequest } from "@/lib/auth";
import { createTwiggyMcpServer } from "@/lib/mcp-server";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

async function handleMcpRequest(req: Request): Promise<Response> {
  const user = await getUserFromRequest(req);
  if (!user) {
    return jsonError(
      "Unauthorized. Provide a valid Authorization: Bearer <token> header (obtainable via POST /api/eval/token or /api/auth/login).",
      401,
      "UNAUTHORIZED"
    );
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  const server = createTwiggyMcpServer(user);

  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    await server.close().catch(() => {});
  }
}

export async function POST(req: Request) {
  return handleMcpRequest(req);
}

export async function GET(req: Request) {
  return handleMcpRequest(req);
}

export async function DELETE(req: Request) {
  return handleMcpRequest(req);
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, mcp-session-id",
    },
  });
}
