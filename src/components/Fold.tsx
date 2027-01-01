import type { ReactNode } from "react";

/** A settings row that opens to show its contents, so the page stays a short list. */
export function Fold({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return <details className="sec fold">
    <summary><span><h2>{title}</h2><small>{hint}</small></span></summary>
    <div className="fold-body">{children}</div>
  </details>;
}
