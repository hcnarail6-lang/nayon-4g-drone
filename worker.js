import { DurableObject } from "cloudflare:workers";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        status: "online",
        project: "NAYON 4G CAMERA DRONE"
      });
    }

    if (url.pathname === "/ws") {
      const id = env.RELAY_ROOM.idFromName("main-room");
      const room = env.RELAY_ROOM.get(id);
      return room.fetch(request);
    }

    return new Response("NAYON 4G SERVER READY");
  }
};

export class RelayRoom extends DurableObject {
  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("WebSocket required", { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    server.accept();

    server.send(JSON.stringify({
      type: "connected",
      message: "Relay ready"
    }));

    return new Response(null, {
      status: 101,
      webSocket: client
    });
  }
}
