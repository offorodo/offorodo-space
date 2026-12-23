/** Provider operations. The API decides what is offered; nothing here assumes a capability. */
export type Option = { value: string; label: string };
export type Action = { id: string; label: string; risk: "disruptive" | "destructive"; effect: string; params?: { name: string; label: string; options?: Option[] }[] };
export type Target = { provider: string; account: string; workspace: string | null; project: string | null; service: string; environment: string | null };
export type Capabilities = { target: Target; health: string; actions: Action[]; notes: string[] };
export type OperationState = "sending" | "pending" | "succeeded" | "accepted" | "failed" | "unknown";
export type Operation = {
  id: string; account_id: string; account_label: string; provider: string; resource_id: string; project: string | null; service: string;
  environment: string | null; action: string; action_label: string; params: { choice?: string }; state: OperationState; message: string;
  created_at: string; updated_at: string;
};
export type Request = { account: string; resource: string; action: string; key: string; params: Record<string, string>; confirm?: string };

export const OPERATION_LABEL: Record<OperationState, string> = {
  sending: "Sending", pending: "Waiting for the provider", succeeded: "Succeeded", accepted: "Accepted, result not reported", failed: "Failed", unknown: "Outcome unknown",
};
export const isRunning = (o: Pick<Operation, "state">) => o.state === "sending" || o.state === "pending";
/** Provider-specific service state changes, distinct from deploy and maintenance actions. */
const LIFECYCLE_ACTIONS = new Set(["start", "suspend", "resume", "stop"]);
export const isLifecycleAction = (a: Pick<Action, "id">) => LIFECYCLE_ACTIONS.has(a.id);
/** What has to be typed for a destructive action, or null when a button is enough. Mirrors the API's check. */
export const confirmPhrase = (action: Action, target: Target) =>
  action.risk !== "destructive" ? null : action.id === "env.delete" ? target.environment : target.service;
/** The newest version of each operation, newest first. */
export const merge = (list: Operation[], next: Operation[]) =>
  [...new Map([...list, ...next].map((o) => [o.id, o])).values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
