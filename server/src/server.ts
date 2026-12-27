
import "dotenv/config";
import app from "./app.js";
import logger from "./utils/logger.js";
import http from "http";
import { initializeWebSocket } from "./websocket/index.js";

const PORT = Number(process.env.PORT) || 3000;

// Create a shared HTTP server
const server = http.createServer(app);

// Initialize WebSocket server
initializeWebSocket(server);

server.listen(PORT, () => {
  logger.info(`SportsHub server started on port ${PORT}`);
});
