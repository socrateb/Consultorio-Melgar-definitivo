const http = require("http");
const crypto = require("crypto");

const HOST = process.env.REALTIME_HOST || "127.0.0.1";
const PORT = Number(process.env.REALTIME_PORT || 3002);
const SECRET = process.env.REALTIME_SECRET || "melgar-realtime-2026";
const ALLOWED_ORIGINS = (process.env.REALTIME_ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const clients = new Set();

function acceptKey(clientKey) {
  return crypto
    .createHash("sha1")
    .update(clientKey + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
    .digest("base64");
}

function createTextFrame(text) {
  const payload = Buffer.from(text, "utf8");
  const len = payload.length;

  if (len <= 125) {
    const header = Buffer.from([0x81, len]);
    return Buffer.concat([header, payload]);
  }

  if (len <= 65535) {
    const header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
    return Buffer.concat([header, payload]);
  }

  const header = Buffer.alloc(10);
  header[0] = 0x81;
  header[1] = 127;
  header.writeBigUInt64BE(BigInt(len), 2);
  return Buffer.concat([header, payload]);
}

function broadcast(message) {
  const data = typeof message === "string" ? message : JSON.stringify(message);
  const frame = createTextFrame(data);

  for (const socket of clients) {
    if (socket.destroyed) {
      clients.delete(socket);
      continue;
    }
    try {
      socket.write(frame);
    } catch {
      clients.delete(socket);
    }
  }
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 2_000_000) {
        reject(new Error("Payload demasiado grande"));
      }
    });
    req.on("end", () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("JSON invalido"));
      }
    });
    req.on("error", reject);
  });
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.length === 0) return true;
  return ALLOWED_ORIGINS.includes(origin);
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    const payload = JSON.stringify({
      ok: true,
      clients: clients.size,
      ts: new Date().toISOString(),
    });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(payload);
    return;
  }

  if (req.method === "POST" && req.url === "/emit") {
    const providedSecret = req.headers["x-realtime-secret"];
    if (SECRET && providedSecret !== SECRET) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "Forbidden" }));
      return;
    }

    try {
      const body = await parseJsonBody(req);
      const event = {
        type: body?.type || "backend.event",
        payload: body?.payload || {},
        timestamp: body?.timestamp || new Date().toISOString(),
        source: body?.source || "backend",
      };
      broadcast(event);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, delivered: clients.size }));
    } catch (error) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ok: false,
          error: error instanceof Error ? error.message : "Bad request",
        })
      );
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: false, error: "Not found" }));
});

server.on("upgrade", (req, socket) => {
  if (req.url !== "/ws") {
    socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
    socket.destroy();
    return;
  }

  const origin = req.headers.origin;
  if (!isAllowedOrigin(origin)) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    socket.destroy();
    return;
  }

  const key = req.headers["sec-websocket-key"];
  if (!key || Array.isArray(key)) {
    socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
    socket.destroy();
    return;
  }

  const headers = [
    "HTTP/1.1 101 Switching Protocols",
    "Upgrade: websocket",
    "Connection: Upgrade",
    `Sec-WebSocket-Accept: ${acceptKey(key)}`,
    "\r\n",
  ];
  socket.write(headers.join("\r\n"));

  clients.add(socket);
  broadcast({
    type: "realtime.connected",
    payload: { clients: clients.size },
    timestamp: new Date().toISOString(),
    source: "realtime-server",
  });

  socket.on("data", (buffer) => {
    if (!buffer || buffer.length < 2) return;
    const opcode = buffer[0] & 0x0f;

    if (opcode === 0x8) {
      try {
        socket.write(Buffer.from([0x88, 0x00]));
      } catch {}
      socket.end();
      clients.delete(socket);
      return;
    }

    if (opcode === 0x9) {
      try {
        socket.write(Buffer.from([0x8a, 0x00]));
      } catch {}
    }
  });

  const remove = () => {
    clients.delete(socket);
  };

  socket.on("close", remove);
  socket.on("end", remove);
  socket.on("error", remove);
});

server.listen(PORT, HOST, () => {
  console.log(`[realtime] ws://${HOST}:${PORT}/ws`);
});
