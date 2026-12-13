import { useId, useState } from "react";
import type { AvatarSpec, PresenceStatus } from "../types";
import { cx, statusColor } from "../utils";

/** Original placeholder anime-style avatar, drawn procedurally. Shown when no custom photo is set. */
export function AvatarArt({ spec }: { spec: AvatarSpec }) {
  const id = useId();
  const { hair, skin, eyes, style, bg } = spec;
  const long = style === "long", bob = style === "bob";
  const bangs = style === "spiky"
    ? "M26 52 L25 35 L33 31 L36 19 L45 27 L52 16 L58 27 L67 21 L68 31 L75 35 L74 52 C70 41 62 37 50 37 C38 37 30 41 26 52Z"
    : "M27 52 C24 28 38 18 50 18 C63 18 77 28 73 52 C69 42 62 36 50 36 C38 36 31 42 27 52Z";
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={bg[0]} /><stop offset="1" stopColor={bg[1]} /></linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id})`} />
      {(long || bob) && <path d={long ? "M24 50 C20 20 80 20 76 50 L80 92 L20 92Z" : "M24 50 C22 22 78 22 76 50 L74 70 L26 70Z"} fill={hair} />}
      <path d="M12 100 C14 82 30 76 50 76 C70 76 86 82 88 100Z" fill="#f4f1ff" />
      <path d="M40 76 L50 88 L60 76Z" fill={bg[1]} opacity=".85" />
      <rect x="44" y="62" width="12" height="16" rx="5" fill={skin} />
      <ellipse cx="50" cy="50" rx="21" ry="24" fill={skin} />
      <path d={bangs} fill={hair} />
      {(["41", "59"] as const).map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="53" rx="5" ry="6.5" fill="#fff" />
          <ellipse cx={x} cy="54" rx="4" ry="5.5" fill={eyes} />
          <ellipse cx={x} cy="55" rx="2" ry="3" fill="#150f30" />
          <circle cx={Number(x) - 1.4} cy="51.5" r="1.5" fill="#fff" />
          <path d={`M${Number(x) - 6} 47.5 Q${x} 45 ${Number(x) + 6} 47.5`} stroke={hair} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
      ))}
      <ellipse cx="34" cy="63" rx="4" ry="2.2" fill="#ff8fb3" opacity=".35" />
      <ellipse cx="66" cy="63" rx="4" ry="2.2" fill="#ff8fb3" opacity=".35" />
      <path d="M45.5 67 Q50 70.5 54.5 67" stroke="#a5566b" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function GroupArt() {
  const id = useId();
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a2a8a" /><stop offset="1" stopColor="#8a4fc4" /></linearGradient></defs>
      <rect width="100" height="100" fill={`url(#${id})`} />
      <circle cx="74" cy="24" r="9" fill="#f3e8ff" opacity=".9" />
      <path d="M0 84 Q50 70 100 84 L100 100 L0 100Z" fill="#241a5c" />
      <path d="M47 86 C48 70 50 62 49 50 L53 50 C53 62 55 72 56 86Z" fill="#2a1b3d" />
      <path d="M50 58 L36 46 M52 56 L66 44" stroke="#2a1b3d" strokeWidth="3" strokeLinecap="round" />
      {[[50,32,20],[34,42,14],[68,40,15],[42,24,12],[60,26,13],[26,52,9],[74,52,9]].map(([x,y,r],i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? "#c58cf5" : "#a66be0"} />
      ))}
      {[[44,34],[58,30],[36,46],[66,44],[50,42]].map(([x,y],i) => <circle key={i} cx={x} cy={y} r="2" fill="#f5d9ff" opacity=".8" />)}
    </svg>
  );
}

interface Props { size?: number; spec?: AvatarSpec; group?: boolean; photoUrl?: string; status?: PresenceStatus; className?: string }
export function Avatar({ size = 48, spec, group, photoUrl, status, className }: Props) {
  const photo = !group ? spec?.photo : undefined;
  const [broken, setBroken] = useState<string | null>(null); // a photo URL that failed to load falls back to the drawn avatar
  return (
    <span className={cx("relative inline-block shrink-0", className)} style={{ width: size, height: size }}>
      <span className="block h-full w-full overflow-hidden rounded-full ring-2 ring-lav-400/30">
        {group && photoUrl ? <img src={photoUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : photo && broken !== photo ? <img src={photo} alt="" loading="lazy" decoding="async" onError={() => setBroken(photo)} className="img-in h-full w-full object-cover" /> : group || !spec ? <GroupArt /> : <AvatarArt spec={spec} />}
      </span>
      {status && (
        <span
          className={cx("absolute bottom-0 right-0 rounded-full ring-2 ring-night-900", statusColor[status])}
          style={{ width: Math.max(10, size * 0.24), height: Math.max(10, size * 0.24) }}
          role="img" aria-label={status}
        />
      )}
    </span>
  );
}
