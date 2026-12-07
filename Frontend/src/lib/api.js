import axios from "axios";

const configuredApiBase = import.meta.env.VITE_API_URL?.trim();
const defaultApiBase = import.meta.env.DEV
    ? "http://localhost:3000/api/v1"
    : "https://enthusiastic-celebration-production-ebd3d082.up.railway.app/api/v1";
export const API_BASE = (configuredApiBase || defaultApiBase).replace(/\/$/, "");

export function getApiConfigurationError() {
    if (!import.meta.env.PROD) return "";
    try {
        const apiUrl = new URL(API_BASE);
        const hostname = apiUrl.hostname.replace(/^\[|\]$/g, "").toLowerCase();
        const apiPath = apiUrl.pathname.replace(/\/$/, "");
        const isLoopback = hostname === "localhost"
            || hostname.endsWith(".localhost")
            || hostname === "::1"
            || hostname === "0.0.0.0"
            || /^127(?:\.\d{1,3}){3}$/.test(hostname);
        if (apiUrl.protocol !== "https:" || isLoopback || apiPath !== "/api/v1") {
            return "VITE_API_URL must be a public HTTPS backend URL ending in /api/v1 (do not use localhost).";
        }
    } catch {
        return "VITE_API_URL must be an absolute HTTPS backend URL ending in /api/v1 (do not use localhost).";
    }

    return "";
}

export async function apiRequest(path, options = {}) {
    const configurationError = getApiConfigurationError();
    if (configurationError) throw new Error(configurationError);

    const { token, body, ...requestOptions } = options;
    const headers = { ...requestOptions.headers };
    const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
    const hasContentType = Object.keys(headers).some(name => name.toLowerCase() === "content-type");
    if (!isFormData && !hasContentType) {
        headers["Content-Type"] = "application/json";
    }
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
        const response = await axios({
            ...requestOptions,
            url: `${API_BASE}${path}`,
            data: body,
            headers,
            withCredentials: true
        });
        return response.data ?? {};
    } catch (requestError) {
        if (axios.isAxiosError(requestError)) {
            throw new Error(requestError.response?.data?.message || (requestError.response
                ? `Request failed (${requestError.response.status})`
                : requestError.message), { cause: requestError });
        }
        throw requestError;
    }
}

export function socketUrl() {
    if (getApiConfigurationError()) return null;
    return API_BASE.replace(/\/api\/v1\/?$/, "");
}

export function formatMoney(value) {
    return new Intl.NumberFormat("en-PK", {
        style: "currency",
        currency: "PKR",
        maximumFractionDigits: 0
    }).format(Number(value) || 0);
}

export function formatDate(value, options = { dateStyle: "medium", timeStyle: "short" }) {
    if (!value) return "Date not set";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Date not set";
    return new Intl.DateTimeFormat("en", options).format(date);
}
