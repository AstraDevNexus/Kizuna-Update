import { getCurrentWindow } from "@tauri-apps/api/window";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { openUrl } from "@tauri-apps/plugin-opener";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { setPlatform } from "@kizuna/shared";

/** Windows desktop adapter. Loaded only when running inside Tauri. */
export function registerTauri() {
  const win = getCurrentWindow();
  setPlatform({
    name: "desktop",
    windowControls: {
      minimize: () => void win.minimize(),
      toggleMaximize: () => void win.toggleMaximize(),
      close: () => void win.close(),
    },
    openExternal: async (url) => { try { await openUrl(url); return true; } catch { return false; } },
    saveFile: async (name, blob) => {
      try {
        const ext = name.includes(".") ? name.split(".").pop()! : "";
        const path = await save({ defaultPath: name, filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : undefined });
        if (!path) return { ok: false, cancelled: true, message: "Save cancelled." };
        await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
        return { ok: true, where: path };
      } catch (e) { return { ok: false, message: `Couldn’t save the file${e instanceof Error ? `: ${e.message}` : "."}` }; }
    },
    notificationPermission: async () => {
      try { return (await isPermissionGranted()) ? "granted" : "prompt"; } catch { return "unsupported"; }
    },
    notify: async (title, body) => {
      try {
        let ok = await isPermissionGranted();
        if (!ok) ok = (await requestPermission()) === "granted";
        if (!ok) return { ok: false, reason: "denied", message: "Windows notifications are turned off for Kizuna. Turn them on in Settings › System › Notifications, then try again." };
        sendNotification({ title, body });
        return { ok: true };
      } catch (e) {
        return { ok: false, reason: "error", message: `Windows couldn’t show the notification${e instanceof Error ? `: ${e.message}` : "."}` };
      }
    },
  });
}
