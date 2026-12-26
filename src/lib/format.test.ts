import { expect, it } from "vitest";
import { describeActivity, fmtBytes } from "./format";

it("formats sizes and activity", () => {
  expect(fmtBytes(0)).toBe("0 KB");
  expect(fmtBytes(2_500_000)).toBe("2.5 MB");
  expect(describeActivity("projects.created")).toBe("Project created");
  expect(describeActivity("theme.updated")).toBe("Theme updated");
  expect(describeActivity("auth.login")).toBe("Signed in");
  expect(describeActivity("infrastructure.operation_failed")).toBe("Infrastructure operation failed");
});

import { excerpt } from "./format";
it("strips Markdown marks from note excerpts", () => {
  expect(excerpt("# Title\n\n- **bold** and [a link](https://a.example)")).toBe("Title bold and a link");
});
