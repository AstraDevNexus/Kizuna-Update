import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getPlatform } from "../services/platform";

const ROUTES = ["/chats", "/memories", "/shared", "/calendar", "/together", "/focus", "/settings"];

/** Desktop-app shortcuts. Disabled in the browser, where Ctrl+1..9 / Ctrl+K belong to the browser. */
export function useDesktopShortcuts() {
  const nav = useNavigate();
  useEffect(() => {
    if (getPlatform().name !== "desktop") return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.key === "k") {
        e.preventDefault();
        const focus = () => document.getElementById("kizuna-search")?.focus();
        if (document.getElementById("kizuna-search")) focus(); else { nav("/chats"); setTimeout(focus, 80); }
      } else if (e.key === ",") { e.preventDefault(); nav("/settings"); }
      else if (/^[1-7]$/.test(e.key)) { e.preventDefault(); nav(ROUTES[Number(e.key) - 1]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav]);
}
