/** Budget colours warn as the bar fills. `plain` is for bars where full is good. */
export const Meter = ({ pct, label, plain }: { pct: number; label: string; plain?: boolean }) =>
  <div className={"meter" + (plain ? "" : pct > 100 ? " over" : pct >= 80 ? " near" : "")} role="img" aria-label={label}><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>;
