import {Label} from "./locale";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export type Variant = "primary" | "secondary" | "text" | "danger";
export const btn = (v: Variant = "secondary") => `btn btn-${v}`;
/** While busy the button keeps its size, shows a spinner and cannot be pressed twice. */
export function Button({ variant, icon, busy, children, disabled, type = "button", ...rest }: { variant?: Variant; icon?: IconName; busy?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...rest} type={type} className={btn(variant)} disabled={disabled || busy} aria-busy={busy || undefined}>{busy ? <i className="spin" aria-hidden="true" /> : icon && <Icon name={icon} />}<Label>{children}</Label></button>;
}
export function ButtonLink({ href, variant, icon, children, away }: { href: string; variant?: Variant; icon?: IconName; children: ReactNode; away?: boolean }) {
  const inside = <>{icon && <Icon name={icon} />}<Label>{children}</Label></>;
  if (/^https?:/.test(href) || away) return <a className={btn(variant)} href={href} {...(/^https?:/.test(href) ? { target: "_blank", rel: "noreferrer" } : {})}>{inside}</a>;
  return <Link className={btn(variant)} href={href}>{inside}</Link>;
}
export const PageHead = ({ title, children }: { title: ReactNode; children?: ReactNode }) => <header className="page-head"><h1><Label>{title}</Label></h1>{children && <p><Label>{children}</Label></p>}</header>;
/** The one number a screen is about. */
export const Hero = ({ label, value, note, children }: { label: ReactNode; value: ReactNode; note?: ReactNode; children?: ReactNode }) => <section className="hero"><h1><span><Label>{label}</Label></span><strong>{value}</strong></h1>{note && <p><Label>{note}</Label></p>}{children}</section>;
export const Actions = ({ children }: { children: ReactNode }) => <div className="actions">{children}</div>;
export const Section = ({ title, more, children }: { title: ReactNode; more?: ReactNode; children: ReactNode }) => <section className="section"><div className="section-head"><h2><Label>{title}</Label></h2>{more}</div>{children}</section>;
export const Rows = ({ children }: { children: ReactNode }) => <ul className="rows">{children}</ul>;
export type Tone = "info" | "success" | "warning" | "error";
export const Pill = ({ tone = "info", children }: { tone?: Tone; children: ReactNode }) => <span className={`pill ${tone}`}><Label>{children}</Label></span>;
/** What every row looks like inside, whether it is a link, a button or plain. */
export const RowBody = ({ title, meta, end, pill, tone, more, children }: { title: ReactNode; meta?: ReactNode; end?: ReactNode; pill?: ReactNode; tone?: Tone; more?: boolean; children?: ReactNode }) => <>
  <span className="row-text"><b>{title}</b>{meta && <small>{meta}</small>}{children}</span>{(end || pill) && <span className="row-end">{end && <strong>{end}</strong>}{pill && <Pill tone={tone}>{pill}</Pill>}</span>}{more && <Icon name="next" />}</>;
export function Row({ href, ...body }: { href?: string } & Parameters<typeof RowBody>[0]) {
  return <li>{href ? <Link className="row" href={href}><RowBody more {...body} /></Link> : <div className="row"><RowBody {...body} /></div>}</li>;
}
export const Facts = ({ items }: { items: ([ReactNode, ReactNode, "total"?] | false | null | "" | undefined)[] }) => <dl className="facts">{items.filter((x) => !!x).map((x, i) => <div key={i} className={x[2]}><dt><Label>{x[0]}</Label></dt><dd>{x[1]}</dd></div>)}</dl>;
export const Notice = ({ tone, children }: { tone: Tone; children: ReactNode }) => <div className={`notice ${tone}`} role={tone === "error" ? "alert" : tone === "success" ? "status" : undefined}><Icon name={tone === "success" ? "check" : "alert"} /><div>{children}</div></div>;
export const Empty = ({ icon, title, children, action }: { icon: IconName; title: ReactNode; children?: ReactNode; action?: ReactNode }) => <div className="empty"><Icon name={icon} /><h2><Label>{title}</Label></h2>{children && <p><Label>{children}</Label></p>}{action}</div>;
/** Budget colours warn as the bar fills. `plain` is for bars where full is good. */
export const Meter = ({ pct, label, plain }: { pct: number; label: string; plain?: boolean }) =>
  <span className={"meter" + (plain ? "" : pct > 100 ? " over" : pct >= 80 ? " near" : "")} role="img" aria-label={label}><i style={{ "--fill": `${Math.max(0, Math.min(100, pct))}%` } as object} /></span>;
export const Tabs = ({ label, items }: { label: string; items: { href: string; text: ReactNode; on: boolean }[] }) => <nav className="tabs" aria-label={label}>{items.map((t) => <Link key={t.href} href={t.href} aria-current={t.on ? "page" : undefined}><Label>{t.text}</Label></Link>)}</nav>;
export const Field = ({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) => <label className="field"><span><Label>{label}</Label></span>{children}{hint && <small>{hint}</small>}</label>;
export const Skeleton = ({ rows = 5 }: { rows?: number }) => <div className="skeleton" role="status"><span className="sr">Loading</span><i className="sk-title" /><i className="sk-hero" /><i className="sk-button" />{Array.from({ length: rows }, (_, i) => <div key={i}><i /><i /></div>)}</div>;
