import { useId } from "react";

const PATH = "M200,100 C260,20 380,20 380,100 C380,180 260,180 200,100 C140,20 20,20 20,100 C20,180 140,180 200,100 Z";

function Mark({ className, width, trace = false }: { className: string; width: number; trace?: boolean }) {
  const id = useId();
  const stroke = `url(#${id})`;
  return <svg className={className} viewBox="0 0 400 200" aria-hidden="true" focusable="false">
    <defs><linearGradient id={id} x1="0%" x2="100%"><stop offset="0" stopColor="#2f7bff" /><stop offset=".55" stopColor="#7b4de0" /><stop offset="1" stopColor="#d23fb8" /></linearGradient></defs>
    {trace && <path className="inf-halo" d={PATH} fill="none" stroke={stroke} strokeWidth={width * 2.6} />}
    <path className={trace ? "inf-track" : undefined} d={PATH} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" />
    {trace && <>
      <path className="inf-trace" d={PATH} pathLength={100} fill="none" stroke={stroke} strokeWidth={width + 2} strokeLinecap="round" />
      <path className="inf-trace-core" d={PATH} pathLength={100} fill="none" stroke="white" strokeWidth={2} strokeLinecap="round" />
    </>}
  </svg>;
}

/** Decorative only (aria-hidden, pointer-events none). Pure SVG + CSS; animation is disabled under prefers-reduced-motion. */
export function InfinityBackdrop({ variant = "hero" }: { variant?: "hero" | "soft" | "dark" }) {
  return <div className={`inf-backdrop inf-${variant}`} aria-hidden="true">
    <span className="inf-glow inf-glow-a" /><span className="inf-glow inf-glow-b" />
    <Mark className="inf-mark inf-mark-main" width={9} trace={variant === "hero"} />
    {variant === "hero" && <>
      <Mark className="inf-mark inf-mini inf-mini-1" width={7} /><Mark className="inf-mark inf-mini inf-mini-2" width={7} />
      <Mark className="inf-mark inf-mini inf-mini-3" width={7} /><Mark className="inf-mark inf-mini inf-mini-4" width={7} />
    </>}
  </div>;
}
