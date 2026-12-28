import { useEffect, useRef } from "react";

export function useMatchSocket(matchIds: string[], onUpdate: () => void) {
  const callbackRef = useRef(onUpdate);
  callbackRef.current = onUpdate;
  const key = matchIds.join(",");

  useEffect(() => {
    if (!key) return;
    const apiBase =
      import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:3000/api";
    const wsUrl = apiBase.replace(/^http/, "ws").replace(/\/api$/, "/ws");
    const socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      for (const matchId of key.split(",")) {
        socket.send(JSON.stringify({ type: "JOIN_MATCH", matchId }));
      }
    };
    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "SCORE_UPDATED") callbackRef.current();
      } catch {
        // ignore non-JSON messages
      }
    };

    return () => socket.close();
  }, [key]);
}