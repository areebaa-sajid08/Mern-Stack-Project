import { useEffect, useRef } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import SiteHeader from "./components/SiteHeader.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import AdminWorkspacePage from "./pages/AdminWorkspacePage.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import BookingsPage from "./pages/BookingsPage.jsx";
import MarketplacePage from "./pages/MarketplacePage.jsx";
import ProviderProfilePage from "./pages/ProviderProfilePage.jsx";
import ProviderWorkspacePage from "./pages/ProviderWorkspacePage.jsx";
import ReceiptPage from "./pages/ReceiptPage.jsx";
import TrackingPage from "./pages/TrackingPage.jsx";
import WalletPage from "./pages/WalletPage.jsx";
import { loadGsap } from "./lib/gsap.js";
import { LanguageProvider } from "./context/LanguageContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";

function AppLayout() {
    const location = useLocation();
    const pageRef = useRef(null);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: "auto" });
    }, [location.pathname]);

    useEffect(() => {
        let cancelled = false;
        let media;
        loadGsap().then(gsap => {
            if (cancelled) return;
            media = gsap.matchMedia();
            media.add("(prefers-reduced-motion: no-preference)", () => {
                gsap.fromTo(pageRef.current, {
                    autoAlpha: 0,
                    y: 10,
                    filter: "blur(3px)"
                }, {
                    autoAlpha: 1,
                    y: 0,
                    filter: "blur(0px)",
                    duration: 0.4,
                    ease: "power2.out",
                    clearProps: "all"
                });
            });
        }).catch(error => console.error("Could not load page transition animations:", error));
        return () => {
            cancelled = true;
            media?.revert();
        };
    }, [location.pathname]);

    return <><SiteHeader /><div ref={pageRef} className="min-h-[calc(100dvh-var(--site-header-height))]"><Outlet /></div></>;
}

function AppRoutes() {
    return (
        <Routes>
            <Route element={<AppLayout />}>
                <Route path="/" element={<MarketplacePage />} />
                <Route path="/providers/:id" element={<ProviderProfilePage />} />
                <Route path="/bookings" element={<ProtectedRoute roles={["customer", "provider", "admin"]}><BookingsPage /></ProtectedRoute>} />
                <Route path="/bookings/:id/receipt" element={<ProtectedRoute roles={["customer", "provider", "admin"]}><ReceiptPage /></ProtectedRoute>} />
                <Route path="/track/:token" element={<TrackingPage />} />
                <Route path="/wallet" element={<ProtectedRoute roles={["customer"]}><WalletPage /></ProtectedRoute>} />
                <Route path="/provider" element={<ProtectedRoute roles={["provider"]}><ProviderWorkspacePage /></ProtectedRoute>} />
                <Route path="/admin" element={<ProtectedRoute roles={["admin"]}><AdminWorkspacePage /></ProtectedRoute>} />
            </Route>
            <Route path="/login" element={<AuthPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}

export default function App() {
    return (
        <AuthProvider>
            <LanguageProvider>
                <ThemeProvider>
                    <BrowserRouter>
                        <AppRoutes />
                    </BrowserRouter>
                </ThemeProvider>
            </LanguageProvider>
        </AuthProvider>
    );
}