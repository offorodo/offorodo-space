import type { ButtonHTMLAttributes, InputHTMLAttributes } from "react";

export const Button = ({ primary, className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) =>
  <button {...p} className={`btn ${primary ? "primary" : ""} ${className}`} />;

export const Field = ({ label, id, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; id: string }) =>
  <div className="field"><label htmlFor={id}>{label}</label><input id={id} className="input" {...p} /></div>;

export const Skeleton = ({ lines = 3 }: { lines?: number }) =>
  <div aria-hidden="true">{Array.from({ length: lines }, (_, i) => <div key={i} className="skel" style={{ width: `${90 - i * 15}%` }} />)}</div>;

export const Notice = ({ children }: { children: React.ReactNode }) => <div role="status" className="notice">{children}</div>;

export const Empty = ({ title, hint, action, onAction }: { title: string; hint: string; action?: string; onAction?: () => void }) =>
  <div className="empty"><strong>{title}</strong><p className="muted">{hint}</p>{action && <Button primary onClick={onAction}>{action}</Button>}</div>;
