import { useId } from "react";

import {
  MARK_BAND,
  MARK_CORK_SHADE,
  MARK_RING,
  MARK_SPEED_LINES,
  MARK_TRANSFORM,
  MARK_WHITE,
} from "@/components/qminton-logo-paths";

// The Qminton mark on a blue tile (the app's blue-600 / blue-900, sky-400 accents).
export function QmintonMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  // Each copy on the page needs its own gradient ids. useId() can contain
  // characters like ":" or "«»" that break url(#...), so keep letters/digits only.
  const id = `qminton-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2563eb" />
          <stop offset="1" stopColor="#1e3a8a" />
        </linearGradient>
        <linearGradient id={`${id}-ring`} x1="225" y1="0" x2="430" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".55" stopColor="#bae6fd" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${id}-tile)`} />
      <g transform={MARK_TRANSFORM}>
        <path fill={`url(#${id}-ring)`} d={MARK_RING} />
        <path fill="#fff" d={MARK_WHITE} />
        <path fill="#e0edff" d={MARK_CORK_SHADE} />
        <path fill="#38bdf8" d={MARK_BAND} />
        {MARK_SPEED_LINES.map(([line, thickness]) => (
          <path key={line} d={line} stroke="#38bdf8" strokeWidth={thickness} strokeLinecap="round" />
        ))}
      </g>
    </svg>
  );
}

// Mark + "Qminton" word with a blue "Q".
export function QmintonLogo({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <QmintonMark size={size} />
      <span className="font-black tracking-tight text-slate-900" style={{ fontSize: size * 0.55 }}>
        <span className="text-blue-600">Q</span>minton
      </span>
    </span>
  );
}
