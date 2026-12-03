import { describe, expect, it } from "vitest";
import { erreursArguments, estObjet, schema } from "./arguments";

const attendu = schema(
  {
    lat: { type: "number", description: "latitude" },
    mode: { type: "string", description: "mode", enum: ["a", "b"] },
  },
  ["lat"],
);

describe("arguments des outils", () => {
  it("reconnaît un objet simple", () => {
    expect(estObjet({})).toBe(true);
    for (const v of [null, [], "x", 3, undefined]) expect(estObjet(v)).toBe(false);
  });

  it("accepte des arguments conformes", () => {
    expect(erreursArguments({ lat: 1, mode: "a" }, attendu)).toEqual([]);
    expect(erreursArguments({}, schema({}))).toEqual([]);
  });

  it("signale les arguments manquants, inconnus, mal typés ou hors liste", () => {
    expect(erreursArguments({}, attendu)).toEqual(["« lat » est obligatoire."]);
    expect(erreursArguments({ lat: "1", mode: "z", toString: 1 }, attendu)).toEqual([
      "« lat » doit être de type number.",
      "« mode » doit valoir : a, b.",
      "Argument inconnu : « toString ».",
    ]);
  });
});
