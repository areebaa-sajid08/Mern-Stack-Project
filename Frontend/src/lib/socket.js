import { io } from "socket.io-client";
import { socketUrl } from "./api.js";

let connection = null;
let connectionToken = null;

export function getSharedSocket(token) {
    const authToken = token || null;
    const url = socketUrl();
    if (!url) return null;
    if (connection && connectionToken === authToken) return connection;

    disconnectSocket();
    connection = io(url, { auth: { token: authToken }, withCredentials: true });
    connectionToken = authToken;
    return connection;
}

export function subscribeToSocket(token, event, listener) {
    const socket = getSharedSocket(token);
    if (!socket) return () => {};
    socket.on(event, listener);
    return () => socket.off(event, listener);
}

export function disconnectSocket() {
    if (!connection) return;
    connection.removeAllListeners();
    connection.disconnect();
    connection = null;
    connectionToken = null;
}
