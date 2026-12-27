
import type { Server } from "http";
import { WebSocketServer } from "ws";
import logger from "../utils/logger.js";

export function initializeWebSocket(server: Server) {
  const wss = new WebSocketServer({
    server,
    path: "/ws",
  });

  wss.on("connection", (socket) => {
    logger.info("New WebSocket client connected");

    socket.send(
      JSON.stringify({
        type: "CONNECTION_ESTABLISHED",
        message: "Welcome to Sports-Hub!",
      }),
    );

    socket.on("message", (message) => {
      logger.info(`WebSocket message received: ${message.toString()}`);
    });

    socket.on("close", () => {
      logger.info("WebSocket client disconnected");
    });

    socket.on("error", (error) => {
      logger.error("WebSocket connection error", error);
    });
  });

  logger.info("WebSocket server initialized on /ws");

  return wss;
}
