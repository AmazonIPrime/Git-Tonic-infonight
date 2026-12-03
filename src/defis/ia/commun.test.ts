// @vitest-environment node
import { describe, expect, it } from "vitest";
import { nettoyer } from "./commun";

describe("textes saisis renvoyés au client", () => {
  it("remplace les caractères de contrôle et invisibles par une espace", () => {
    expect(nettoyer("Radio‮cachée\u0007")).toBe("Radio cachée ");
    expect(nettoyer("Gourde 1 L")).toBe("Gourde 1 L");
  });
});
