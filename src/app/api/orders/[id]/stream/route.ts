import { getUserFromRequest } from "@/lib/auth";
import { trackOrder } from "@/lib/commerce";
import { jsonError } from "@/lib/http";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getUserFromRequest(req);
  if (!user) return jsonError("Unauthorized", 401);

  const { id } = await context.params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let lastStatus = "";
      let closed = false;

      const sendUpdate = async () => {
        if (closed) return;
        try {
          const order = await trackOrder(user, id);
          if (order.status !== lastStatus) {
            lastStatus = order.status;
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(order)}\n\n`)
            );
          }
          if (order.status === "DELIVERED" || order.status === "CANCELLED") {
            closed = true;
            clearInterval(timer);
            controller.close();
          }
        } catch {
          closed = true;
          clearInterval(timer);
          controller.close();
        }
      };

      sendUpdate();
      const timer = setInterval(sendUpdate, 3000);

      req.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(timer);
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
