import { io } from "socket.io-client";

// http://localhost:5000/api  ->  http://localhost:5000
const url =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/api\/?$/, "");

export const socket = io(url, { autoConnect: false });