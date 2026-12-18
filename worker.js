import { DurableObject } from "cloudflare:workers";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        status: "online",
        project: "NAYON 4G CAMERA DRONE",
        relay: "ready"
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
  constructor(ctx, env) {
    super(ctx, env);
    this.clients = new Map();
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("WebSocket required", {
        status: 426
      });
    }

    const url = new URL(request.url);
    const role = url.searchParams.get("role");

    if (!["remote", "drone", "mobile"].includes(role)) {
      return new Response("Invalid role", {
        status: 400
      });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    server.accept();

    this.clients.set(server, role);

    server.send(JSON.stringify({
      type: "connected",
      role: role
    }));

    server.addEventListener("message", event => {
      this.handleMessage(server, event.data);
    });

    server.addEventListener("close", () => {
      this.clients.delete(server);
    });

    server.addEventListener("error", () => {
      this.clients.delete(server);
    });

    return new Response(null, {
      status: 101,
      webSocket: client
    });
  }

  handleMessage(sender, raw) {
    let data;

    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }

    const role = this.clients.get(sender);

    const allowed = {
      remote: ["camera_pan_tilt", "ping"],
      drone: ["telemetry", "ping"],
      mobile: ["ping"]
    };

    if (!role || !allowed[role]?.includes(data.type)) {
      return;
    }

    const message = JSON.stringify({
      ...data,
      source: role,
      timestamp: Date.now()
    });

    for (const [socket, targetRole] of this.clients) {
      if (socket === sender) continue;

      const shouldSend =
        (role === "remote" && targetRole === "drone") ||
        (role === "drone" &&
          (targetRole === "remote" || targetRole === "mobile"));

      if (shouldSend) {
        try {
          socket.send(message);
        } catch {
          this.clients.delete(socket);
        }
      }
    }
  }
}
