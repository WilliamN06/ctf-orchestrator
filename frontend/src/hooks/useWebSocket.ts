import { useEffect, useRef, useState } from "react";
import type { ScoreboardMessage } from "../lib/types";

/** Live scoreboard feed. Reconnects with exponential backoff, capped at 30s. */
export function useScoreboardSocket(onMessage: (msg: ScoreboardMessage) => void) {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onMessage);
  handler.current = onMessage;

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retryMs = 1000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let closed = false;

    const connect = () => {
      const proto = window.location.protocol === "https:" ? "wss" : "ws";
      socket = new WebSocket(`${proto}://${window.location.host}/ws/scoreboard`);
      socket.onopen = () => {
        setConnected(true);
        retryMs = 1000;
      };
      socket.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg?.type === "scoreboard") handler.current(msg);
        } catch {
          // ignore anything that isn't JSON
        }
      };
      socket.onclose = () => {
        setConnected(false);
        if (closed) return;
        timer = setTimeout(connect, retryMs);
        retryMs = Math.min(retryMs * 2, 30_000);
      };
      socket.onerror = () => socket?.close();
    };

    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      socket?.close();
    };
  }, []);

  return connected;
}
