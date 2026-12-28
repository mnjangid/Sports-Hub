
import type { Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import logger from "../utils/logger.js";
import {
    authenticateWebSocketToken,
    type AuthenticatedWsUser,
} from "./websocketAuth.js";

import {
  broadcastToMatch,
  joinMatchRoom,
  leaveMatchRoom,
  removeSocketFromAllRooms,
} from "./matchRooms.js";

const authenticatedClients = new WeakMap<
    WebSocket,
    AuthenticatedWsUser
>();

type ClientMessage =
    | { type: "JOIN_MATCH"; matchId: string }
    | { type: "LEAVE_MATCH"; matchId: string }
    | { type: "TEST_BROADCAST"; matchId: string }
    | { type: "AUTH"; token: string };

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

        const authTimeout = setTimeout(() => {
            if (!authenticatedClients.has(socket)) {
                sendMessage(socket, {
                    type: "ERROR",
                    message: "Authentication timeout",
                });

                socket.close(1008, "Authentication required");
            }
        }, 10000);

        sendMessage(socket, {
            type: "CONNECTION_ESTABLISHED",
            message: "Welcome to Sports-Hub!",
        });

        socket.on("message", async (rawMessage) => {
            let message: unknown;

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
                !("type" in message) ||
                typeof message.type !== "string"
            ) {
                sendMessage(socket, {
                    type: "ERROR",
                    message: "Invalid message format",
                });
                return;
            }
            const incoming = message as Record<string, unknown>;

            // Authentication is the only permitted first message.
            if (incoming.type === "AUTH") {
                if (authenticatedClients.has(socket)) {
                    sendMessage(socket, {
                        type: "ERROR",
                        message: "Client is already authenticated",
                    });
                    return;
                }

                if (typeof incoming.token !== "string" || !incoming.token.trim()) {
                    sendMessage(socket, {
                        type: "ERROR",
                        message: "Authentication token is required",
                    });
                    return;
                }

                try {
                    const user = await authenticateWebSocketToken(incoming.token);

                    if (!user) {
                        sendMessage(socket, {
                            type: "AUTH_FAILED",
                            message: "Invalid or expired authentication token",
                        });

                        socket.close(1008, "Authentication failed");
                        return;
                    }

                    authenticatedClients.set(socket, user);
                    clearTimeout(authTimeout);

                    sendMessage(socket, {
                        type: "AUTH_SUCCESS",
                        message: "WebSocket authentication successful",
                        user: {
                            userId: user.userId,
                            universityId: user.universityId,
                            roles: user.roles,
                        },
                    });

                    logger.info(`WebSocket authenticated: ${user.userId}`);
                } catch (error) {
                    logger.error("WebSocket authentication error", error);

                    sendMessage(socket, {
                        type: "ERROR",
                        message: "Authentication service unavailable",
                    });

                    socket.close(1011, "Authentication error");
                }

                return;
            }

            // Reject all other messages until authentication succeeds.
            if (!authenticatedClients.has(socket)) {
                sendMessage(socket, {
                    type: "ERROR",
                    message: "Please authenticate first",
                });
                return;
            }

            switch (incoming.type) {
                case "JOIN_MATCH": {
                    if (
                        typeof incoming.matchId !== "string" ||
                        !incoming.matchId.trim()
                    ) {
                        sendMessage(socket, {
                            type: "ERROR",
                            message: "Valid matchId is required",
                        });
                        return;
                    }

                    joinMatchRoom(incoming.matchId, socket);

                    sendMessage(socket, {
                        type: "JOINED_MATCH",
                        matchId: incoming.matchId,
                        message: "Successfully subscribed to match",
                    });

                    logger.info(
                        `Client joined match room: ${incoming.matchId}`,
                    );

                    break;
                }

                case "LEAVE_MATCH": {
                    if (
                        typeof incoming.matchId !== "string" ||
                        !incoming.matchId.trim()
                    ) {
                        sendMessage(socket, {
                            type: "ERROR",
                            message: "Valid matchId is required",
                        });
                        return;
                    }

                    leaveMatchRoom(incoming.matchId, socket);

                    sendMessage(socket, {
                        type: "LEFT_MATCH",
                        matchId: incoming.matchId,
                    });

                    logger.info(
                        `Client left match room: ${incoming.matchId}`,
                    );

                    break;
                }

                case "TEST_BROADCAST": {
                    if (
                        typeof incoming.matchId !== "string" ||
                        !incoming.matchId.trim()
                    ) {
                        sendMessage(socket, {
                            type: "ERROR",
                            message: "Valid matchId is required",
                        });
                        return;
                    }

                    broadcastToMatch(incoming.matchId, {
                        type: "TEST_BROADCAST",
                        matchId: incoming.matchId,
                        message: "Hello, match viewers!",
                    });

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
            clearTimeout(authTimeout);
            authenticatedClients.delete(socket);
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
