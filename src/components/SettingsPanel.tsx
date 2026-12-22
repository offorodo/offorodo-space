"use client";
import { useEffect, useState } from "react";
import { getApi, type ApiStatus, type Session } from "@/lib/api";
import { Notice, Skeleton } from "./ui";

export function SettingsPanel() {
  const [data, setData] = useState<[Session, ApiStatus] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { Promise.all([getApi().getSession(), getApi().getStatus()]).then(setData).catch(() => setFailed(true)); }, []);
  return <><h1>Settings</h1>
    {failed ? <Notice>Could not load account details. Refresh to try again.</Notice> : !data ? <Skeleton /> :
      <section className="card">
        <p>Signed in as <strong>{data[0].user.username}</strong> ({data[0].user.role})</p>
        <p>Session expires {new Date(data[0].session.expires_at).toLocaleString()}</p>
        <p>API {data[1].api}, database {data[1].database}</p>
      </section>}
  </>;
}
