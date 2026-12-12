import React from "react";
import { createRoot } from "react-dom/client";
import { KizunaApp } from "@kizuna/shared";

// Register the native adapter before first render when running inside the Tauri shell.
if ("__TAURI_INTERNALS__" in window) {
  const { registerTauri } = await import("./platform/tauri");
  registerTauri();
}

// Inside the Android (Capacitor) shell.
if ((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) {
  const { registerCapacitor } = await import("./platform/capacitor");
  await registerCapacitor();
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><KizunaApp /></React.StrictMode>);
