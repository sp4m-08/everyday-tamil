import type { CSSProperties } from "react";

export type TapeKind = "clear" | "masking" | "washi" | "print";

function scallopPath(radius: number, bump: number, bumps: number): string {
  const pt = (angle: number, r: number) =>
    `${(60 + r * Math.cos(angle)).toFixed(2)} ${(60 + r * Math.sin(angle)).toFixed(2)}`;
  let d = `M${pt(0, radius)}`;
  for (let i = 0; i < bumps; i += 1) {
    const a0 = (i / bumps) * Math.PI * 2;
    const a1 = ((i + 1) / bumps) * Math.PI * 2;
    d += ` Q${pt((a0 + a1) / 2, radius + bump * 2)} ${pt(a1, radius)}`;
  }
  return `${d}Z`;
}

const BADGE_OUTER = scallopPath(51, 4.2, 14);
const BADGE_INNER = scallopPath(46, 3.6, 14);

interface ScallopedBadgeProps {
  size?: number;
  className?: string;
}

export function ScallopedBadge({ size, className = "" }: ScallopedBadgeProps) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={`block shrink-0 overflow-visible select-none ${className}`}
    >
      <path d={BADGE_OUTER} fill="#fffdf4" />
      <path d={BADGE_INNER} fill="#0d4f20" />
      <circle
        cx="60"
        cy="60"
        r="37"
        fill="none"
        stroke="#c9f227"
        strokeWidth="1.6"
        strokeDasharray="2.5 3.5"
      />
      <text
        x="60"
        y="64"
        textAnchor="middle"
        fill="#c9f227"
        fontSize="24"
        className="pt-display font-extrabold tracking-[0.5px]"
      >
        TAMIL
      </text>
      <text
        x="60"
        y="80"
        textAnchor="middle"
        fill="#fffdf4"
        fontSize="8.2"
        letterSpacing="2"
        className="pt-display font-bold"
      >
        EVERYDAY
      </text>
      <path d="M44 40 l3 -6 l3 6 l-3 6z M70 40 l3 -6 l3 6 l-3 6z" fill="#ffd51f" />
      <ellipse
        cx="42"
        cy="30"
        rx="16"
        ry="6"
        fill="#ffffff"
        opacity="0.18"
        transform="rotate(-28 42 30)"
      />
    </svg>
  );
}

interface TapeStripProps {
  kind?: TapeKind;
  x: string;
  y: string;
  w: string;
  r?: number;
  className?: string;
}

export function TapeStrip({
  kind = "masking",
  x,
  y,
  w,
  r = 0,
  className = "",
}: TapeStripProps) {
  const style = {
    left: x,
    top: y,
    width: w,
    "--r": `${r}deg`,
  } as CSSProperties;

  return (
    <i aria-hidden="true" className={`pt-tp pt-tp-${kind} ${className}`} style={style}>
      <b className="pt-tp-in" />
    </i>
  );
}

interface StickerDaisyProps {
  petals?: number;
  color?: string;
  center?: string;
  className?: string;
}

export function StickerDaisy({
  petals = 8,
  color = "#ffd51f",
  center = "#ff7a1a",
  className = "",
}: StickerDaisyProps) {
  const angles = Array.from({ length: petals }, (_, i) => (i * 360) / petals);
  const rx = petals > 6 ? 11 : 15;

  return (
    <svg
      aria-hidden="true"
      viewBox="-62 -62 124 124"
      className={`pointer-events-none select-none ${className}`}
    >
      <g fill="#fffdf4" stroke="#fffdf4" strokeWidth="10" strokeLinejoin="round">
        {angles.map((a) => (
          <ellipse key={a} cx="0" cy="-25" rx={rx} ry="25" transform={`rotate(${a})`} />
        ))}
      </g>
      <g fill={color}>
        {angles.map((a) => (
          <ellipse key={a} cx="0" cy="-25" rx={rx} ry="25" transform={`rotate(${a})`} />
        ))}
      </g>
      <g fill="#000000" opacity="0.08">
        {angles.map((a) => (
          <ellipse key={a} cx="3" cy="-22" rx={rx * 0.5} ry="18" transform={`rotate(${a})`} />
        ))}
      </g>
      <circle r="15" fill={center} />
      <g fill="#7c3510" opacity="0.45">
        <circle cx="-5" cy="-4" r="2" />
        <circle cx="4" cy="-6" r="1.8" />
        <circle cx="6" cy="4" r="2" />
        <circle cx="-3" cy="6" r="1.6" />
        <circle cx="0" cy="0" r="1.6" />
      </g>
      <ellipse
        cx="-16"
        cy="-34"
        rx="6"
        ry="13"
        fill="#ffffff"
        opacity="0.4"
        transform="rotate(-32 -16 -34)"
      />
    </svg>
  );
}
