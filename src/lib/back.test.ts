import { describe, expect, it } from "vitest";
import { visit } from "./back";

describe("back trail", () => {
  it("adds pages and ignores a repeat", () => {
    expect(visit(visit(visit([], "/dashboard"), "/notes"), "/notes")).toEqual(["/dashboard", "/notes"]);
  });
  it("shortens when going to the previous page, so Back does not ping-pong", () => {
    expect(visit(["/dashboard", "/notes"], "/dashboard")).toEqual(["/dashboard"]);
  });
});
