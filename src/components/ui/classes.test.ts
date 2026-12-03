import { describe, expect, it } from "vitest";
import { cx } from "./classes";

describe("cx", () => {
  it("assemble les classes et ignore les valeurs fausses", () => {
    expect(cx("a", false, null, undefined, "", "b")).toBe("a b");
    expect(cx()).toBe("");
  });
});
