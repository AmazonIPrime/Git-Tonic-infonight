import { describe, expect, it } from "vitest";
import { ATTENTE_MAX, empiler, FILE_VIDE, rang, retirer, type EntreeNotification, type EtatFile } from "./file";

const n = (cle: string, niveau: EntreeNotification["niveau"] = "info", extra: Partial<EntreeNotification> = {}): EntreeNotification => ({ cle, niveau, titre: `titre ${cle}`, ...extra });
const empilerTout = (...entrees: EntreeNotification[]): EtatFile => entrees.reduce(empiler, FILE_VIDE);
const cles = (e: EtatFile) => [e.courante?.cle, ...e.attente.map((a) => a.cle)];

describe("file de notifications : priorité", () => {
  it("affiche la première arrivée et met les suivantes en attente, dans l'ordre", () => {
    const e = empilerTout(n("a"), n("b"), n("c"));
    expect(cles(e)).toEqual(["a", "b", "c"]);
  });

  it("classe l'urgence avant l'important avant l'info", () => {
    expect([rang(n("x", "urgence")), rang(n("x", "important")), rang(n("x", "info"))]).toEqual([0, 1, 2]);
    const e = empilerTout(n("a", "info"), n("b", "info"), n("c", "important"), n("d", "urgence"), n("e", "important"));
    // c (important) passe devant a, puis d (urgence) devant c ; à rang égal, l'ordre d'arrivée est gardé (c avant e, a avant b).
    expect(cles(e)).toEqual(["d", "c", "e", "a", "b"]);
  });

  it("une urgence passe devant la notification affichée, qui repart en tête de l'attente", () => {
    const e = empilerTout(n("a", "info"), n("b", "info"), n("c", "urgence"));
    expect(e.courante?.cle).toBe("c");
    expect(e.attente.map((a) => a.cle)).toEqual(["a", "b"]);
  });

  it("une notification de même rang ou moins pressante n'interrompt pas celle qui est affichée", () => {
    const e = empilerTout(n("a", "important"), n("b", "important"), n("c", "info"));
    expect(cles(e)).toEqual(["a", "b", "c"]);
  });
});

describe("file de notifications : doublons, unicité, bornes", () => {
  it("remplace une notification de même clé déjà affichée (elle repart pour sa durée)", () => {
    const avant = empilerTout(n("recalcul"));
    const apres = empiler(avant, { ...n("recalcul", "important"), titre: "Recalcul impossible" });
    expect(apres.courante).toMatchObject({ cle: "recalcul", niveau: "important", titre: "Recalcul impossible" });
    expect(apres.courante?.id).not.toBe(avant.courante?.id);
    expect(apres.attente).toEqual([]);
  });

  it("remplace une notification de même clé en attente au lieu de la doubler", () => {
    const e = empilerTout(n("a"), n("gps"), { ...n("gps"), titre: "Signal retrouvé" });
    expect(e.attente).toHaveLength(1);
    expect(e.attente[0].titre).toBe("Signal retrouvé");
  });

  it("n'affiche une notification unique qu'une fois, même après sa disparition", () => {
    const e1 = empilerTout(n("man:1", "info", { unique: true }));
    const e2 = retirer(e1, e1.courante?.id ?? -1);
    expect(e2.courante).toBeNull();
    expect(empiler(e2, n("man:1", "info", { unique: true }))).toBe(e2);
    // Sans « unique », le même événement peut revenir (hors itinéraire, deux fois).
    const e3 = empiler(e2, n("hors-itineraire", "important"));
    const e4 = retirer(e3, e3.courante?.id ?? -1);
    expect(empiler(e4, n("hors-itineraire", "important")).courante?.cle).toBe("hors-itineraire");
  });

  it(`abandonne la moins pressante et la plus ancienne au-delà de ${ATTENTE_MAX} en attente`, () => {
    let e = empilerTout(n("courante", "important"));
    for (const cle of ["i1", "i2", "p1", "i3", "p2"]) e = empiler(e, n(cle, cle.startsWith("p") ? "important" : "info"));
    expect(e.attente.map((a) => a.cle)).toEqual(["p1", "p2", "i2", "i3"]);
    expect(e.attente).toHaveLength(ATTENTE_MAX);
  });
});

describe("file de notifications : retrait", () => {
  it("passe à la suivante quand la notification affichée disparaît ou est balayée", () => {
    const e = empilerTout(n("a"), n("b"));
    const apres = retirer(e, e.courante?.id ?? -1);
    expect(cles(apres)).toEqual(["b"]);
    expect(retirer(apres, apres.courante?.id ?? -1).courante).toBeNull();
  });

  it("ignore un retrait visant une notification déjà remplacée (minuterie en retard)", () => {
    const e = empilerTout(n("a"));
    const ancien = e.courante?.id ?? -1;
    const remplacee = empiler(e, { ...n("a"), titre: "mise à jour" });
    expect(retirer(remplacee, ancien)).toBe(remplacee);
    expect(retirer(FILE_VIDE, 3)).toBe(FILE_VIDE);
  });
});
