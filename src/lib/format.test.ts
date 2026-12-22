import { expect, it } from "vitest";
import { describeActivity, fmtBytes } from "./format";

it("formats sizes and activity", () => {
  expect(fmtBytes(0)).toBe("0 KB");
  expect(fmtBytes(2_500_000)).toBe("2.5 MB");
  expect(describeActivity("projects.created")).toBe("Project created");
  expect(describeActivity("auth.login")).toBe("Signed in");
});
