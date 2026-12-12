// Dev-only harness (not part of the production build): /splash-preview.html?ready=<seconds>
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import "@kizuna/shared";
import { GroupsEmpty } from "../../../packages/shared/src/components/GroupsEmpty";
import { MoonlightSplash } from "../../../packages/shared/src/components/splash/MoonlightSplash";

function Preview() {
  if (new URLSearchParams(location.search).get("view") === "empty") return <div style={{ maxWidth: 420, margin: "40px auto" }}><GroupsEmpty onCreate={() => {}} /></div>;
  const [ready, setReady] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => { const s = Number(new URLSearchParams(location.search).get("ready")); if (s > 0) { const id = setTimeout(() => setReady(true), s * 1000); return () => clearTimeout(id); } }, []);
  return gone ? <p style={{ color: "#fff" }}>done</p> : <MoonlightSplash ready={ready} onDone={() => setGone(true)} />;
}
createRoot(document.getElementById("root")!).render(<Preview />);
