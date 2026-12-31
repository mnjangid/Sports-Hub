import { useEffect, useRef } from "react";
import { useAppSelector } from "../store/hooks";

export function useMatchSocket(matchIds: string[], onUpdate: () => void) {
  const token = useAppSelector((state) => state.auth.token);
  const callbackRef = useRef(onUpdate);
  callbackRef.current = onUpdate;
  const key = matchIds.join(",");

  useEffect(() => {
    if (!key || !token) return;
    const apiBase =
      import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:3000/api";
    const wsUrl = apiBase.replace(/^http/, "ws").replace(/\/api$/, "/ws");
    const socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      socket.send(
        JSON.stringify({
          type: "AUTH",
          token,
        })
      );
    };
    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === "AUTH_SUCCESS") {
          for (const matchId of key.split(",")) {
            socket.send(
              JSON.stringify({
                type: "JOIN_MATCH",
                matchId,
              })
            );
          }
        }

        if (data.type === "SCORE_UPDATED") {
          callbackRef.current();
        }

        if (data.type === "AUTH_FAILED") {
          console.error("WebSocket authentication failed:", data.message);
        }

        if (data.type === "ERROR") {
          console.error("WebSocket error:", data.message);
        }
      } catch {
        // Ignore non-JSON messages.
      }
    };

    socket.onerror = (error) => {
      console.error("WebSocket connection error:", error);
    };

    return () => socket.close();
  }, [key, token]);
}