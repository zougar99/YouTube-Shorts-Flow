"use client";

import { useId } from "react";

/**
 * The Maqass mark: a pair of scissors whose blades form a play triangle.
 * The same drawing is in app/icon.svg (favicon) and public/logo.svg (lockup).
 */
export function LogoMark({ className }: { className?: string }) {
  const gradient = `mq${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg viewBox="0 0 512 512" className={className} role="img" aria-label="Maqass">
      <defs>
        <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="512" y2="512">
          <stop offset="0" stopColor="#FF6B57" />
          <stop offset=".55" stopColor="#E5262B" />
          <stop offset="1" stopColor="#B3122B" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#${gradient})`} />
      {/* handles */}
      <path
        d="M132 170L216 256L132 342"
        fill="none"
        stroke="#fff"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="124" cy="164" r="56" fill="#fff" />
      <circle cx="124" cy="348" r="56" fill="#fff" />
      <circle cx="124" cy="164" r="26" fill={`url(#${gradient})`} />
      <circle cx="124" cy="348" r="26" fill={`url(#${gradient})`} />
      {/* blades: two wedges that together form a play triangle */}
      <g fill="#fff" stroke="#fff" strokeWidth="26" strokeLinejoin="round">
        <path d="M216 152V232L422 238Z" transform="rotate(-4.5 216 256)" />
        <path d="M216 360V280L422 274Z" transform="rotate(4.5 216 256)" />
      </g>
    </svg>
  );
}
