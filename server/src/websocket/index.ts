
import type { Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import logger from "../utils/logger.js";

import {
  joinMatchRoom,
  leaveMatchRoom,
  removeSocketFromAllRooms,
} from "./matchRooms.js";

type ClientMessage =
  | {
      type: "JOIN_MATCH";
      matchId: string;
    }
  | {
      type: "LEAVE_MATCH";
      matchId: string;
    };

function sendMessage(
  socket: WebSocket,
  payload: object,
) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

export function initializeWebSocket(server: Server) {
  const wss = new WebSocketServer({
    server,
    path: "/ws",
  });

  wss.on("connection", (socket) => {
    logger.info("New WebSocket client connected");

    sendMessage(socket, {
      type: "CONNECTION_ESTABLISHED",
      message: "Welcome to Sports-Hub!",
    });

    socket.on("message", (rawMessage) => {
      let message: ClientMessage;

      try {
        message = JSON.parse(rawMessage.toString());
      } catch {
        sendMessage(socket, {
          type: "ERROR",
          message: "Invalid JSON message",
        });
        return;
      }

      if (
        typeof message !== "object" ||
        message === null ||
        typeof message.type !== "string"
      ) {
        sendMessage(socket, {
          type: "ERROR",
          message: "Invalid message format",
        });
        return;
      }

      switch (message.type) {
        case "JOIN_MATCH": {
          if (
            typeof message.matchId !== "string" ||
            !message.matchId.trim()
          ) {
            sendMessage(socket, {
              type: "ERROR",
              message: "Valid matchId is required",
            });
            return;
          }

          joinMatchRoom(message.matchId, socket);

          sendMessage(socket, {
            type: "JOINED_MATCH",
            matchId: message.matchId,
            message: "Successfully subscribed to match",
          });

          logger.info(
            `Client joined match room: ${message.matchId}`,
          );

          break;
        }

        case "LEAVE_MATCH": {
          if (
            typeof message.matchId !== "string" ||
            !message.matchId.trim()
          ) {
            sendMessage(socket, {
              type: "ERROR",
              message: "Valid matchId is required",
            });
            return;
          }

          leaveMatchRoom(message.matchId, socket);

          sendMessage(socket, {
            type: "LEFT_MATCH",
            matchId: message.matchId,
          });

          logger.info(
            `Client left match room: ${message.matchId}`,
          );

          break;
        }

        default:
          sendMessage(socket, {
            type: "ERROR",
            message: "Unknown event type",
          });
      }
    });

    socket.on("close", () => {
      removeSocketFromAllRooms(socket);
      logger.info("WebSocket client disconnected");
    });

    socket.on("error", (error) => {
      logger.error("WebSocket connection error", error);
    });
  });

  logger.info("WebSocket server initialized on /ws");

  return wss;
}
