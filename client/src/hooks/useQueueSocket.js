import { useEffect, useRef, useState } from "react";
import { socket } from "../api/socket.js";
import { todayIST } from "../utils/date.js";

// Calls onUpdate whenever any of these services' queues change. Returns the connection state.
export default function useQueueSocket(serviceIds, onUpdate) {
  const cb = useRef(onUpdate);
  cb.current = onUpdate;
  const [connected, setConnected] = useState(socket.connected);
  const key = serviceIds.join(",");

  useEffect(() => {
    if (!key) return;
    const ids = key.split(",");
    const date = todayIST();

    const join = () => ids.forEach((serviceId) => socket.emit("join", { serviceId, date }));
    const refresh = () => cb.current();
    const onConnect = () => {
      setConnected(true);
      join();
      refresh();
    };
    const onDisconnect = () => setConnected(false);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("queue:update", refresh);

    if (socket.connected) {
      setConnected(true);
      join();
    } else {
      socket.connect();
    }

    const poll = setInterval(refresh, 30000); // safety net

    return () => {
      ids.forEach((serviceId) => socket.emit("leave", { serviceId, date }));
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("queue:update", refresh);
      clearInterval(poll);
    };
  }, [key]);

  return connected;
}