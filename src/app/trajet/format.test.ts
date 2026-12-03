import { describe, expect, it } from "vitest";
import { formaterDistance, formaterDuree } from "./format";

describe("formats d'affichage", () => {
  it.each([
    [0, "0 m"],
    [999.4, "999 m"],
    [1250, "1,3 km"],
  ])("distance %d m → %s", (m, attendu) => expect(formaterDistance(m)).toBe(attendu));
  it.each([
    [0.5, "30 min"],
    [1, "1 h"],
    [2.25, "2 h 15"],
    [1.1, "1 h 06"],
  ])("durée %d h → %s", (h, attendu) => expect(formaterDuree(h)).toBe(attendu));
});
