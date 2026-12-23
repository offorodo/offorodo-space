import { expect, it } from "vitest";
import { confirmPhrase, isRunning, merge, type Action, type Operation, type Target } from "./operations";

const target = { service: "api", environment: "staging" } as Target;
const action = (id: string, risk: Action["risk"]) => ({ id, risk }) as Action;

it("asks for the name only before destructive actions", () => {
  expect(confirmPhrase(action("deploy", "disruptive"), target)).toBeNull();
  expect(confirmPhrase(action("suspend", "destructive"), target)).toBe("api");
  expect(confirmPhrase(action("env.delete", "destructive"), target)).toBe("staging");
});

it("replaces an operation with its newer state, newest first", () => {
  const op = (id: string, state: Operation["state"], created_at: string) => ({ id, state, created_at }) as Operation;
  const list = merge([op("a", "pending", "1")], [op("b", "failed", "2"), op("a", "succeeded", "1")]);
  expect(list.map((o) => [o.id, o.state])).toEqual([["b", "failed"], ["a", "succeeded"]]);
  expect(list.some(isRunning)).toBe(false);
});
