export type BackAction = "close-overlay" | "to-chats" | "minimize";

/** What the Android back button should do. Pure so it can be tested without a device. */
export function backAction(pathname: string, overlayOpen: boolean): BackAction {
  if (overlayOpen) return "close-overlay";          // dialog, menu or bottom sheet is open
  if (pathname === "/chats" || pathname === "/") return "minimize"; // home: leave the app (keeps you signed in)
  return "to-chats";                                  // inside a chat or any other section: go home
}
