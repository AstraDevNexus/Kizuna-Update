import { useEffect, useState } from "react";
export function useMediaQuery(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const f = () => setM(mq.matches);
    mq.addEventListener("change", f); f();
    return () => mq.removeEventListener("change", f);
  }, [q]);
  return m;
}
export const useIsDesktop = () => useMediaQuery("(min-width: 1024px)");
