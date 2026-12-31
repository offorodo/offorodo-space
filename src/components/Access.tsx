"use client";
import { createContext, useContext } from "react";
import { canOpen } from "@/lib/access";
import { Button } from "./ui";
import { Icon } from "./icons";
import "./access.css";

type Access = { guest: boolean; can: (section: string) => boolean };
const OWNER: Access = { guest: false, can: () => true };
const Context = createContext<Access>(OWNER);
export const useAccess = () => useContext(Context);
export const accessFor = (sections: string[] | null): Access => sections ? { guest: true, can: (s) => canOpen(`/${s}`, sections) } : OWNER;
export const AccessProvider = Context.Provider;

/** The lock beside a navigation link the guest cannot open. */
export const Lock = () => <span className="lock"><Icon name="lock" /><span className="lock-text">Locked</span></span>;

/** Stands in for a locked page. It draws shapes only and loads nothing. */
export function Locked({ onBack }: { onBack: () => void }) {
  return <div className="locked">
    <div className="locked-shapes" aria-hidden="true">
      <i className="wide" />{Array.from({ length: 6 }, (_, i) => <i key={i} />)}
    </div>
    <div className="locked-note" role="alert">
      <Icon name="lock" />
      <p>You don’t have access to this section.</p>
      <Button primary autoFocus onClick={onBack}>Go back</Button>
    </div>
  </div>;
}
