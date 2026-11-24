import { useId } from "react";

import styles from "@/features/intro/intro.module.css";

// Drawn badminton gear lying on the court. Decoration only (aria-hidden).

// Each drawing needs its own gradient ids (same reason as in qminton-logo.tsx).
function useSvgId() {
  return `intro-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
}

const FEATHERS = [0, 1].flatMap((layer) =>
  Array.from({ length: 9 }, (_, index) => ({
    isFront: layer === 1,
    angle: layer === 1 ? (index - 4) * 6.6 : (index - 4) * 7.6 + 3,
  })),
);

export function Shuttlecock() {
  const id = useSvgId();
  return (
    <svg className={styles.shuttle} viewBox="-110 -20 220 270" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-feather`} x2="1">
          <stop stopColor="#cfd5cf" />
          <stop offset=".45" stopColor="#fff" />
          <stop offset="1" stopColor="#d9ded8" />
        </linearGradient>
        <radialGradient id={`${id}-cork`} cx=".36" cy=".35">
          <stop stopColor="#fff" />
          <stop offset=".6" stopColor="#ebe9e1" />
          <stop offset="1" stopColor="#9d9b90" />
        </radialGradient>
      </defs>
      {FEATHERS.map(({ isFront, angle }) => (
        <g key={`${isFront}${angle}`} transform={`rotate(${angle} 0 250)`} opacity={isFront ? 1 : 0.85}>
          <path
            d="M-2 200 L-3 118 C-19 96 -20 34 -9 -3 Q2 -13 13 5 C21 40 17 96 3 118 L2 200Z"
            fill={isFront ? `url(#${id}-feather)` : "#bcc4bc"}
            stroke="#9aa49b"
            strokeWidth=".8"
          />
          <path d="M0 205 L2 4" stroke="#b7a67c" strokeWidth="2.4" />
        </g>
      ))}
      <g fill="none">
        <path d="M-33 158 Q0 148 33 158 M-42 128 Q0 114 42 128" stroke="#fff" strokeWidth="4" />
        <path d="M-33 160 Q0 150 33 160 M-42 130 Q0 116 42 130" stroke="#8b958c" strokeWidth="1.2" />
      </g>
      <path d="M-29 188 H29 L28 206 C28 258 -28 258 -28 206Z" fill={`url(#${id}-cork)`} />
      <path d="M-29 187 H29 L28 199 H-28Z" fill="#2563eb" />
      <path d="M-27 189 H4 L3 197 H-27Z" fill="#7fb0ff" opacity=".7" />
    </svg>
  );
}

export function Racket() {
  const id = useSvgId();
  return (
    <svg className={styles.racket} viewBox="0 0 300 940" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-frame`} x2="1" y2="1">
          <stop stopColor="#8fd3ff" />
          <stop offset=".3" stopColor="#2563eb" />
          <stop offset=".6" stopColor="#17378f" />
          <stop offset="1" stopColor="#4b8bff" />
        </linearGradient>
        <linearGradient id={`${id}-shaft`} x2="1">
          <stop stopColor="#15181c" />
          <stop offset=".35" stopColor="#98a3ad" />
          <stop offset=".6" stopColor="#3a4148" />
          <stop offset="1" stopColor="#0d0f11" />
        </linearGradient>
        <linearGradient id={`${id}-grip`} x2="1">
          <stop stopColor="#b9bfc4" />
          <stop offset=".35" stopColor="#fff" />
          <stop offset=".7" stopColor="#e1e5e7" />
          <stop offset="1" stopColor="#8d959b" />
        </linearGradient>
        <pattern id={`${id}-strings`} width="13" height="13" patternUnits="userSpaceOnUse">
          <path d="M6.5 0V13M0 6.5H13" stroke="#fbfdf8" strokeWidth="1.5" />
        </pattern>
        <pattern id={`${id}-wrap`} width="46" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
          <path d="M0 28H46" stroke="#808990" strokeWidth="3" />
          <path d="M0 25H46" stroke="#fff" strokeWidth="2" />
        </pattern>
      </defs>
      <ellipse cx="150" cy="180" rx="122" ry="157" fill={`url(#${id}-strings)`} />
      <rect x="144" y="350" width="12" height="310" fill={`url(#${id}-shaft)`} />
      <path d="M118 322 L142 368 L142 388 H158 V368 L182 322 Q150 344 118 322Z" fill={`url(#${id}-frame)`} />
      <g fill="none">
        <ellipse cx="150" cy="180" rx="126" ry="161" stroke="#0d2362" strokeWidth="15" />
        <ellipse cx="150" cy="180" rx="126" ry="161" stroke={`url(#${id}-frame)`} strokeWidth="12" />
        <ellipse cx="148" cy="178" rx="127" ry="162" stroke="#fff" strokeOpacity=".55" strokeWidth="2" />
      </g>
      <path d="M144 630 H156 L169 668 H131Z" fill="#1b4fd1" />
      <rect x="130" y="664" width="40" height="246" rx="6" fill={`url(#${id}-grip)`} />
      <rect x="130" y="664" width="40" height="246" rx="6" fill={`url(#${id}-wrap)`} />
      <rect x="126" y="900" width="48" height="26" rx="8" fill="#1d3f9e" />
      <rect x="130" y="903" width="40" height="5" rx="2" fill="#6ea0ff" />
    </svg>
  );
}

// The net across the page, with a shuttlecock that landed under it.
export function NetDivider() {
  return (
    <div className={styles.netzone} aria-hidden="true">
      <div className={styles.net}>
        <div className={styles.meshshadow} />
        <div className={styles.mesh} />
        <div className={styles.tape} />
        <div className={`${styles.post} ${styles.l}`} />
        <div className={`${styles.post} ${styles.r}`} />
      </div>
      <Shuttlecock />
    </div>
  );
}
