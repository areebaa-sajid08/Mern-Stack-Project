import axios from "axios";

export const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:3000/api/v1").replace(/\/$/, "");
console.log('hello',API_BASE);

export async function apiRequest(path, options = {}) {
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
