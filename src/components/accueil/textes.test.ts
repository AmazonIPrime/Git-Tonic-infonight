import { describe, expect, it } from "vitest";
import type { ResumeTrajet } from "@/lib/domain/trajet";
import { dateRelative, formaterMetres, formaterNombreEtapes, noteAltitudes } from "./textes";

const MAINTENANT = new Date("2026-12-04T10:00:00Z");

describe("date relative, à l'heure de l'explorateur", () => {
  it.each([
    ["2026-12-04T06:00:00Z", "aujourd’hui"],
    ["2026-12-03T22:30:00Z", "aujourd’hui"], // 0 h 30 le 4 décembre à Windhoek (UTC+2)
    ["2026-12-03T12:00:00Z", "hier"],
    ["2026-12-01T12:00:00Z", "il y a 3 jours"],
    ["2026-11-28T12:00:00Z", "il y a 6 jours"],
  ])("%s → %s", (iso, attendu) => expect(dateRelative(new Date(iso), MAINTENANT)).toBe(attendu));

  it("donne une date courte au-delà d'une semaine, avec l'année si elle diffère", () => {
    expect(dateRelative(new Date("2026-11-20T12:00:00Z"), MAINTENANT)).toBe("20 nov.");
    expect(dateRelative(new Date("2025-11-20T12:00:00Z"), MAINTENANT)).toBe("20 nov. 2025");
  });

  it("donne aussi une date courte pour une date future (horloge décalée)", () => {
    expect(dateRelative(new Date("2026-12-06T12:00:00Z"), MAINTENANT)).toBe("6 déc.");
  });

  it("respecte le fuseau demandé et signale une date illisible", () => {
    expect(dateRelative(new Date("2026-12-03T22:30:00Z"), MAINTENANT, "UTC")).toBe("hier");
    expect(dateRelative(new Date("pas une date"), MAINTENANT)).toBe("date inconnue");
  });
});

describe("formats", () => {
  it("écrit les mètres entiers avec le séparateur de milliers", () => {
    expect(formaterMetres(1239.6)).toMatch(/^1\s240\sm$/);
    expect(formaterMetres(12)).toBe(`12${String.fromCodePoint(0xa0)}m`);
  });

  it("accorde le nombre d'étapes", () => {
    expect(formaterNombreEtapes(1)).toBe("1 étape");
    expect(formaterNombreEtapes(14)).toBe("14 étapes");
  });
});

describe("réserve sur les altitudes", () => {
  const resume = (r: Partial<ResumeTrajet>): ResumeTrajet => ({
    distanceM: 12_400,
    deniveleMonteeM: 380,
    deniveleDescenteM: 120,
    dureeH: 4 + 10 / 60,
    passages: [],
    altitudesIncompletes: false,
    ...r,
  });

  it("ne dit rien quand toutes les altitudes sont connues", () => {
    expect(noteAltitudes(resume({}), false)).toBeNull();
  });

  it("signale les altitudes en partie manquantes", () => {
    expect(noteAltitudes(resume({ altitudesIncompletes: true }), false)).toBe("Altitudes en partie indisponibles.");
  });

  it("dit que la durée ignore la pente quand aucune altitude n'est connue", () => {
    expect(noteAltitudes(resume({ altitudesIncompletes: true }), true)).toBe("Altitudes indisponibles : durée calculée sans la pente.");
  });
});
