import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getPlatform } from "../services/platform";
import { backAction } from "../utils/backNav";

/** Wires the Android back button and notification taps into the router. No-op on web and desktop. */
export function useNativeNavigation() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const path = useRef(pathname); path.current = pathname;

  useEffect(() => {
    const p = getPlatform();
    const offBack = p.onBack?.(() => {
      const overlay = !!document.querySelector('[role="dialog"], [role="menu"]');
      const action = backAction(path.current, overlay);
      if (action === "close-overlay") { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); return true; }
      if (action === "to-chats") { nav("/chats"); return true; }
      return false;
    });
    const offTap = p.onNotificationOpen?.((path) => nav(path));
    return () => { offBack?.(); offTap?.(); };
  }, [nav]);
}
