import { useEffect, useMemo, useState } from "react";
import AuthContext from "./auth-context.js";
import { apiRequest } from "../lib/api.js";
import { disconnectSocket } from "../lib/socket.js";

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        apiRequest("/auth/me")
            .then(result => {
                if (active) setUser(result.user);
            })
            .catch(() => {
                if (active) setUser(null);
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
            setToken(result.token);
            setUser(result.user);
            return result.user;
        },
        async signUp(details) {
            const result = await apiRequest("/auth/register", {
                method: "POST",
                body: JSON.stringify(details)
            });
            setToken(result.token);
            setUser(result.user);
            return result.user;
        },
        async signOut() {
            disconnectSocket();
            try {
                await apiRequest("/auth/logout", { method: "POST", token });
            } finally {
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
