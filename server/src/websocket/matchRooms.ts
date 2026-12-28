
import WebSocket from "ws";

// Each match has a Set of connected WebSocket clients.
const matchRooms = new Map<string, Set<WebSocket>>();

export function joinMatchRoom(
  matchId: string,
  socket: WebSocket,
) {
  let room = matchRooms.get(matchId);

  // Create the room if it doesn't exist.
  if (!room) {
    room = new Set<WebSocket>();
    matchRooms.set(matchId, room);
  }

  // Set automatically prevents duplicate socket entries.
  room.add(socket);
}

export function leaveMatchRoom(
  matchId: string,
  socket: WebSocket,
) {
  const room = matchRooms.get(matchId);

  if (!room) return;

  room.delete(socket);

  // Delete empty rooms to avoid unnecessary memory usage.
  if (room.size === 0) {
    matchRooms.delete(matchId);
  }
}

export function removeSocketFromAllRooms(socket: WebSocket) {
  for (const [matchId, room] of matchRooms) {
    room.delete(socket);

    if (room.size === 0) {
      matchRooms.delete(matchId);
    }
  }
}

export function broadcastToMatch(matchId: string, payload: object) {
  const room = matchRooms.get(matchId);

  if (!room) {
    return;
  }

  const message = JSON.stringify(payload);

  for (const socket of room) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(message);
    }
  }
}
