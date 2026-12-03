import { describe, expect, it } from "vitest";
import { faitNuit, hauteurSoleil } from "./soleil";

describe("hauteurSoleil", () => {
  it("met le soleil presque au zénith à midi sur l'équateur à l'équinoxe, et sous l'horizon à minuit", () => {
    expect(hauteurSoleil(new Date("2026-03-20T12:07:00Z"), 0, 0)).toBeGreaterThan(88);
    expect(hauteurSoleil(new Date("2026-03-20T00:07:00Z"), 0, 0)).toBeLessThan(-88);
  });

  it("donne la nuit à Windhoek à 1 h du matin heure locale et le jour à midi", () => {
    expect(faitNuit(new Date("2026-12-03T23:00:00Z"), -22.56, 17.08)).toBe(true);
    expect(faitNuit(new Date("2026-12-04T10:30:00Z"), -22.56, 17.08)).toBe(false);
  });
});
