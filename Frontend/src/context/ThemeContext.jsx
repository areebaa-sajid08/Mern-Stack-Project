import { useLayoutEffect, useMemo, useState } from "react";
import ThemeContext from "./theme-context.js";

export function ThemeProvider({ children }) {
    const [theme, setTheme] = useState(() => localStorage.getItem("sahulat-theme") === "dark" ? "dark" : "light");

    useLayoutEffect(() => {
        localStorage.setItem("sahulat-theme", theme);
        document.documentElement.dataset.theme = theme;
    }, [theme]);

    const value = useMemo(() => ({ theme, setTheme }), [theme]);

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
