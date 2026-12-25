import { CallProvider } from "./contexts/CallContext";
import { CallScreen } from "./components/call/CallScreen";
import { CallEnded, IncomingCall } from "./components/call/IncomingCall";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { ChatView } from "./components/ChatView";
import { DesktopShell } from "./components/DesktopShell";
import { MobileShell } from "./components/MobileShell";
import { AttachmentViewerHost } from "./components/AttachmentViewer";
import { ToastHost } from "./components/Toast";
import { MoonlightSplash } from "./components/splash/MoonlightSplash";
import { AppProvider } from "./contexts/AppContext";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { useIsDesktop } from "./hooks/useMediaQuery";
import { useNativeNavigation } from "./hooks/useNativeNav";
import { ChatsDesktop } from "./pages/ChatsDesktop";
import { ClaimInvite, SetupRequired, SignedOutFlow, VerifyEmail } from "./pages/AuthPages";
import { MobileHome } from "./pages/MobileHome";
import { SettingsPage } from "./pages/Pages";
import { MemoriesPage } from "./pages/MemoriesPage";
import { SharedSpacePage } from "./pages/SharedSpacePage";
import { SharedProvider } from "./contexts/SharedContext";
import { CalendarPage } from "./pages/CalendarPage";
import { FocusPage } from "./pages/FocusPage";
import { TogetherPage } from "./pages/TogetherPage";
import { CalendarProvider } from "./contexts/CalendarContext";
import { ReminderBanner } from "./components/ReminderBanner";
import { ConnectionBanner } from "./components/ConnectionBanner";
import type { Member } from "./types";
import { applyFonts } from "./services/fonts";
import { useKeyboardInset } from "./hooks/useKeyboardInset";

/** Low-end phones (few cores / little memory / data saver) get a lighter look: fewer animations, no blur. */
function useMotionTier() {
  useEffect(() => {
    const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const weak = (n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) <= 2 || n.connection?.saveData === true;
    document.documentElement.dataset.motion = weak ? "lite" : "full";
  }, []);
}

function MobileChat() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  return <ChatView chatId={id} onBack={() => nav("/chats")} />;
}

function AppRoutes() {
  const desktop = useIsDesktop();
  useNativeNavigation(); useMotionTier();
  return (
    <Routes>
      <Route element={desktop ? <DesktopShell /> : <MobileShell />}>
        <Route path="/chats" element={desktop ? <ChatsDesktop /> : <MobileHome />} />
        <Route path="/chats/:id" element={desktop ? <ChatsDesktop /> : <MobileChat />} />
        <Route path="/memories" element={<MemoriesPage />} />
        <Route path="/shared" element={<SharedSpacePage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/together" element={<TogetherPage />} />
        <Route path="/focus" element={<FocusPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/chats" replace />} />
    </Routes>
  );
}

/** Plain backdrop used while the Moonlight intro (BootSplash) is still covering the screen. */
const Splash = () => <div className="h-full bg-night-950" aria-hidden />;

function LiveApp() {
  const { user, members, profile } = useAuth();
    const live = useMemo(() => ({
    meId: user!.uid,
    isOwner: profile?.role === "owner",
    members: members.map<Member>((m) => ({ id: m.uid, name: m.username, status: "offline", role: m.role, avatar: m.avatar })),
  }), [user, members, profile?.role]);
  if (!live.members.length) return <Splash />;
  return <AppProvider live={live}><CallProvider><CalendarProvider><SharedProvider><ReminderBanner /><ConnectionBanner /><BrowserRouter><AppRoutes /></BrowserRouter></SharedProvider></CalendarProvider><IncomingCall /><CallEnded /><CallScreen /></CallProvider></AppProvider>;
}

function Gate() {
  const { status } = useAuth();
  switch (status) {
    case "loading": return <Splash />;
    case "unconfigured": return <SetupRequired />;
    case "signedOut": return <SignedOutFlow />;
    case "unverified": return <VerifyEmail />;
    case "needsClaim": return <ClaimInvite />;
    case "ready": return <LiveApp />;
    case "demo":
      return (
        <AppProvider>
          <div role="status" className="pointer-events-none fixed left-1/2 top-1 z-50 -translate-x-1/2 whitespace-nowrap rounded-full bg-warn/90 px-3 py-0.5 text-kz11 font-medium text-black">Demo mode · nothing is saved</div>
          <CalendarProvider><SharedProvider><ReminderBanner /><ConnectionBanner /><BrowserRouter><AppRoutes /></BrowserRouter></SharedProvider></CalendarProvider>
        </AppProvider>
      );
  }
}

/** Intro plays once per launch and never again; it dissolves as soon as auth + members have resolved. */
function BootSplash() {
  const { status, members } = useAuth();
  const [show, setShow] = useState(true);
  const done = useCallback(() => setShow(false), []);
  const ready = status === "ready" ? members.length > 0 : status !== "loading";
  return show ? <MoonlightSplash ready={ready} onDone={done} /> : null;
}

export function KizunaApp() {
  useEffect(() => { void applyFonts(); }, []); // saved custom fonts apply from the very first screen
  useKeyboardInset();
  return <AuthProvider><Gate /><AttachmentViewerHost /><ToastHost /><BootSplash /></AuthProvider>;
}
