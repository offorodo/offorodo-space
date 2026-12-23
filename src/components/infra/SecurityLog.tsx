"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { describeActivity, fmtWhen } from "@/lib/format";
import { Notice } from "../ui";

type Entry = { id: string; action: string; created_at: string; metadata: Record<string, unknown> };

/** Sign-ins, key changes, operations and refused requests. */
export function SecurityLog() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    apiFetch<{ data: Entry[] }>("/api/v1/infrastructure/audit").then((r) => setEntries(r.data), (e: Error) => setError(e.message));
  }, []);
  const details = (m: Entry["metadata"]) => Object.entries(m).filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`).join(", ");
  return <>
    <h2>Security history</h2>
    {error && <Notice>{error}</Notice>}
    {entries && <div className="cc-scroll"><table className="cc-table">
      <thead><tr><th scope="col">Event</th><th scope="col">Details</th><th scope="col">When</th></tr></thead>
      <tbody>{entries.map((e) => <tr key={e.id}>
        <td data-label="Event">{describeActivity(e.action)}</td>
        <td data-label="Details">{details(e.metadata)}</td>
        <td data-label="When">{fmtWhen(e.created_at)}</td>
      </tr>)}</tbody>
    </table></div>}
  </>;
}
