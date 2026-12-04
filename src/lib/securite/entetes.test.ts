import { describe, expect, it } from "vitest";
import { ENTETES_SECURITE } from "./entetes";

describe("en-têtes de sécurité HTTP", () => {
  const parCle = new Map(ENTETES_SECURITE.map((e) => [e.key, e.value]));

  it("empêche le navigateur de deviner le type MIME", () => {
    expect(parCle.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("interdit l'inclusion du site dans une iframe (ancien et moderne)", () => {
    expect(parCle.get("X-Frame-Options")).toBe("DENY");
    expect(parCle.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });

  it("limite la fuite de provenance vers les autres origines", () => {
    expect(parCle.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("ne déclare chaque en-tête qu'une seule fois", () => {
    expect(parCle.size).toBe(ENTETES_SECURITE.length);
  });
});
