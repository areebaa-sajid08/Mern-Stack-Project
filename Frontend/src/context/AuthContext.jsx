import { useEffect, useMemo, useState } from "react";
import AuthContext from "./auth-context.js";
import { apiRequest } from "../lib/api.js";
import { disconnectSocket } from "../lib/socket.js";

const TOKEN_STORAGE_KEY = "sahulat-session-token";

function readStoredToken() {
    try {
        return sessionStorage.getItem(TOKEN_STORAGE_KEY) || null;
    } catch {
        return null;
    }
}

function writeStoredToken(nextToken) {
    try {
        if (nextToken) {
            sessionStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
        } else {
            sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        }
    } catch {
        // Ignore storage errors in restricted browsing contexts.
    }
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(() => readStoredToken());
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const storedToken = readStoredToken();
        apiRequest("/auth/me", storedToken ? { token: storedToken } : {})
            .then(result => {
                if (active) setUser(result.user);
            })
            .catch(() => {
                if (active) {
                    writeStoredToken(null);
                    setToken(null);
                    setUser(null);
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const value = useMemo(() => ({
        user,
        token,
        loading,
        async signIn(credentials) {
            const result = await apiRequest("/auth/login", {
                method: "POST",
                body: JSON.stringify(credentials)
            });
            writeStoredToken(result.token);
            setToken(result.token);
            setUser(result.user);
            return result.user;
        },
        async signUp(details) {
            const result = await apiRequest("/auth/register", {
                method: "POST",
                body: JSON.stringify(details)
            });
            writeStoredToken(result.token);
            setToken(result.token);
            setUser(result.user);
            return result.user;
        },
        async signOut() {
            disconnectSocket();
            try {
                await apiRequest("/auth/logout", { method: "POST", token });
            } finally {
                writeStoredToken(null);
                setToken(null);
                setUser(null);
            }
        },
        async refreshUser() {
            const result = await apiRequest("/auth/me", { token });
            setUser(result.user);
            return result.user;
        }
    }), [user, token, loading]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
