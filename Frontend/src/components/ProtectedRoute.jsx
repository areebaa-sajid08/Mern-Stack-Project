import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth.js";

export default function ProtectedRoute({ roles, children }) {
    const { user, loading } = useAuth();
    const location = useLocation();

    if (loading) return <div className="flex min-h-[calc(100dvh-var(--site-header-height))] items-center justify-center gap-3 px-4 text-xs text-[#88948b]"><span className="size-[17px] flex-none animate-spin rounded-full border-2 border-[#dfe7dd] border-t-[#50785b]" />Checking your session</div>;
    if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
    return children;
}
