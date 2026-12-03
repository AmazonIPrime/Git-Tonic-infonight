import { describe, expect, it } from "vitest";
import {
  ERREURS_SAISIE,
  VALEURS_VIDES,
  calculerEcheance,
  conformiteGlobale,
  estUrgent,
  formaterDate,
  libelleEcheance,
  etapesEnTexte,
  libellePeriodicite,
  lireEtapes,
  lireIdentifiant,
  lireValeursSaisie,
  messageErreurExecution,
  planifierEtapes,
  trierParEcheance,
  validerExecution,
  validerProtocole,
  valeursDe,
  type ErreurSaisie,
  type EtapeExistante,
  type SuiviProtocole,
} from "./protocoles";

describe("saisie des protocoles", () => {
  it("lit une étape par ligne avec son critère facultatif", () => {
    expect(lireEtapes("Mesurer la tension | tension ≥ 12 V\r\n\n  Nettoyer les panneaux  \nVérifier |  ")).toEqual([
      { libelle: "Mesurer la tension", critere: "tension ≥ 12 V" },
      { libelle: "Nettoyer les panneaux", critere: null },
      { libelle: "Vérifier", critere: null },
    ]);
  });

  it("valide un protocole périodique ou ponctuel", () => {
    expect(validerProtocole({ nom: " Panneaux ", categorie: "énergie", periodicite: "7", etapes: "Nettoyer" })).toEqual({
      protocole: { nom: "Panneaux", categorie: "énergie", periodiciteJours: 7, etapes: [{ libelle: "Nettoyer", critere: null }] },
    });
    expect(validerProtocole({ nom: "Bilan", categorie: "santé", periodicite: "", etapes: "Pouls" })).toMatchObject({
      protocole: { periodiciteJours: null },
    });
  });

  it("refuse une saisie incomplète ou incohérente en nommant la raison", () => {
    const ok = { nom: "Bilan", categorie: "santé", periodicite: "1", etapes: "Pouls" };
    const refus: [Record<string, unknown>, ErreurSaisie][] = [
      [{ nom: "" }, "nom"],
      [{ nom: "a".repeat(81) }, "nom"],
      [{ categorie: "cuisine" }, "categorie"],
      [{ periodicite: "0" }, "periodicite"],
      [{ periodicite: "1.5" }, "periodicite"],
      [{ periodicite: "366" }, "periodicite"],
      [{ periodicite: "abc" }, "periodicite"],
      [{ etapes: "" }, "etapes"],
      [{ etapes: undefined }, "etapes"],
      [{ etapes: "x\n".repeat(31) }, "trop_etapes"],
      [{ etapes: "| critère sans étape" }, "ligne"],
      [{ etapes: "a".repeat(121) }, "ligne"],
      [{ etapes: `Pouls | ${"a".repeat(121)}` }, "ligne"],
    ];
    for (const [mauvais, erreur] of refus) expect(validerProtocole({ ...ok, ...mauvais })).toEqual({ erreur });
  });

  it("nomme la limite dans le message de chaque erreur de saisie", () => {
    expect(ERREURS_SAISIE.trop_etapes).toBe("30 étapes au plus.");
    expect(ERREURS_SAISIE.ligne).toContain("120 caractères au plus");
    expect(ERREURS_SAISIE.nom).toContain("80 caractères");
    expect(ERREURS_SAISIE.periodicite).toContain("de 1 à 365");
  });

  it("garde le texte tapé tel quel pour le réafficher", () => {
    const tape = { nom: " Bilan ", categorie: "cuisine", periodicite: "1.5", etapes: "Pouls\n\nTension | < 14 " };
    expect(lireValeursSaisie(tape)).toEqual(tape);
    expect(lireValeursSaisie({ nom: new Blob() })).toEqual({ nom: "", categorie: "", periodicite: "", etapes: "" });
    expect(VALEURS_VIDES).toEqual({ nom: "", categorie: "santé", periodicite: "", etapes: "" });
  });

  it("remet un protocole enregistré en texte de formulaire, relu à l'identique", () => {
    const etapes = [{ libelle: "Pouls", critere: null }, { libelle: "Tension", critere: "< 14" }];
    expect(etapesEnTexte(etapes)).toBe("Pouls\nTension | < 14");
    expect(lireEtapes(etapesEnTexte(etapes))).toEqual(etapes);
    expect(valeursDe({ nom: "Bilan", categorie: "santé", periodiciteJours: 3, etapes })).toEqual({
      nom: "Bilan",
      categorie: "santé",
      periodicite: "3",
      etapes: "Pouls\nTension | < 14",
    });
    expect(valeursDe({ nom: "Radio", categorie: "communication", periodiciteJours: null, etapes })).toMatchObject({ periodicite: "" });
  });

  it("lit un identifiant positif", () => {
    expect(lireIdentifiant(" 12 ")).toBe(12);
    for (const v of ["0", "-1", "1.5", "abc", "", undefined, 3]) expect(lireIdentifiant(v)).toBeNull();
  });

  it("décrit la périodicité", () => {
    expect(libellePeriodicite(null)).toBe("Ponctuel");
    expect(libellePeriodicite(1)).toBe("Tous les jours");
    expect(libellePeriodicite(14)).toBe("Tous les 14 jours");
  });
});

describe("modification des étapes d'un protocole", () => {
  const existante = (id: number, libelle: string, utilisee: boolean, critere: string | null = null): EtapeExistante => ({
    id,
    libelle,
    critere,
    utilisee,
  });

  it("garde les étapes identiques, même déplacées, et crée les nouvelles", () => {
    const plan = planifierEtapes(
      [existante(1, "Pouls", true), existante(2, "Tension", true, "< 14")],
      [{ libelle: "Tension", critere: "< 14" }, { libelle: "Température", critere: null }, { libelle: "Pouls", critere: null }],
    );
    expect(plan).toEqual({
      etapes: [
        { id: 2, libelle: "Tension", critere: "< 14" },
        { id: null, libelle: "Température", critere: null },
        { id: 1, libelle: "Pouls", critere: null },
      ],
      archivees: [],
      supprimees: [],
    });
  });

  it("archive une étape retirée ou retouchée qui a un historique, supprime celle qui n'en a pas", () => {
    const plan = planifierEtapes(
      [existante(1, "Pouls", true), existante(2, "Tension", true, "< 14"), existante(3, "Poids", false), existante(4, "Pouls", false)],
      [{ libelle: "Pouls", critere: null }, { libelle: "Tension", critere: "< 15" }],
    );
    expect(plan.etapes.map((e) => e.id)).toEqual([1, null]);
    expect(plan.archivees).toEqual([2]);
    expect(plan.supprimees).toEqual([3, 4]);
  });
});

describe("exécution d'un protocole", () => {
  it("lit le résultat de chaque étape par son identifiant", () => {
    const saisie = { etapes: "12,7", "etat-7": "non_conforme", "remarque-7": " 11,2 V ", "etat-12": "conforme" };
    expect(validerExecution(saisie, [12, 7])).toEqual({
      resultats: [
        { etapeId: 12, conforme: true, remarque: "" },
        { etapeId: 7, conforme: false, remarque: "11,2 V" },
      ],
    });
  });

  it("refuse une étape non cochée, une remarque trop longue ou un protocole sans étape", () => {
    const refus = { erreur: "execution" };
    expect(validerExecution({ etapes: "1,2", "etat-1": "conforme" }, [1, 2])).toEqual(refus);
    expect(validerExecution({ etapes: "1", "etat-1": "peut-être" }, [1])).toEqual(refus);
    expect(validerExecution({ etapes: "1", "etat-1": "conforme", "remarque-1": "a".repeat(201) }, [1])).toEqual(refus);
    expect(validerExecution({ etapes: "" }, [])).toEqual(refus);
  });

  it("refuse une exécution affichée avant une modification du protocole", () => {
    const coche = { "etat-1": "conforme", "etat-2": "conforme", "etat-3": "conforme" };
    const modifie = { erreur: "protocole_modifie" };
    for (const etapes of ["1,2", "1,2,3,4", "2,1,3", "1,x,3", "", undefined]) {
      expect(validerExecution({ ...coche, etapes }, [1, 2, 3])).toEqual(modifie);
    }
  });

  it("donne le message d'une erreur d'exécution lue dans l'URL", () => {
    expect(messageErreurExecution("protocole_modifie")).toBe("Le protocole a été modifié entre-temps, rouvre-le pour l'exécuter.");
    expect(messageErreurExecution("execution")).toContain("pour chaque étape");
    for (const inconnu of ["nom", "toString", undefined, ["execution"]]) expect(messageErreurExecution(inconnu)).toBeNull();
  });

  it("n'est conforme que si toutes les étapes le sont", () => {
    const conforme = { conforme: true, remarque: "" };
    expect(conformiteGlobale([conforme, conforme])).toBe(true);
    expect(conformiteGlobale([conforme, { conforme: false, remarque: "" }])).toBe(false);
    expect(conformiteGlobale([])).toBe(false);
  });
});

describe("échéances des protocoles", () => {
  const maintenant = new Date("2026-12-03T21:00:00Z");
  const suivi = (periodiciteJours: number | null, derniereExecution: string | null, autres: Partial<SuiviProtocole> = {}) => ({
    periodiciteJours,
    derniereExecution,
    creeLe: "2026-11-30T10:00:00Z",
    dernierConforme: derniereExecution === null ? null : true,
    ...autres,
  });

  it("calcule la prochaine date due après la dernière exécution", () => {
    expect(calculerEcheance(suivi(7, "2026-11-20T08:00:00Z"), maintenant)).toEqual({ statut: "en_retard", date: "2026-11-27", jours: -6 });
    expect(calculerEcheance(suivi(1, "2026-12-02T21:59:00Z"), maintenant)).toEqual({ statut: "aujourdhui", date: "2026-12-03", jours: 0 });
    expect(calculerEcheance(suivi(3, "2026-12-03T06:00:00Z"), maintenant)).toEqual({ statut: "a_venir", date: "2026-12-06", jours: 3 });
  });

  it("rend dû un protocole périodique jamais exécuté le jour de sa création, en retard ensuite", () => {
    expect(calculerEcheance(suivi(7, null, { creeLe: "2026-12-03T06:00:00Z" }), maintenant)).toEqual({
      statut: "aujourdhui",
      date: "2026-12-03",
      jours: 0,
    });
    expect(calculerEcheance(suivi(7, null), maintenant)).toEqual({ statut: "en_retard", date: "2026-11-30", jours: -3 });
  });

  it("compte les jours à l'heure du Namib (UTC+2), pas en temps universel", () => {
    // 23 h 30 UTC le 3 = 1 h 30 le 4 à Windhoek : le protocole quotidien fait cette nuit compte pour le 4.
    const faitCetteNuit = suivi(1, "2026-12-03T23:30:00Z");
    expect(calculerEcheance(faitCetteNuit, new Date("2026-12-04T06:00:00Z"))).toEqual({ statut: "a_venir", date: "2026-12-05", jours: 1 });
    // Fait le 3 au soir, il est dû dès minuit heure locale, deux heures avant le changement de jour universel.
    const faitHierSoir = suivi(1, "2026-12-03T18:00:00Z");
    expect(calculerEcheance(faitHierSoir, new Date("2026-12-03T22:30:00Z"))).toEqual({ statut: "aujourdhui", date: "2026-12-04", jours: 0 });
    expect(calculerEcheance(suivi(7, null, { creeLe: "2026-12-03T23:00:00Z" }), new Date("2026-12-04T10:00:00Z"))).toEqual({
      statut: "aujourdhui",
      date: "2026-12-04",
      jours: 0,
    });
  });

  it("ne termine un protocole ponctuel que sur une exécution conforme", () => {
    expect(calculerEcheance(suivi(null, null), maintenant)).toEqual({ statut: "jamais_fait" });
    expect(calculerEcheance(suivi(null, "2026-12-01T06:00:00Z"), maintenant)).toEqual({ statut: "termine" });
    const nonConforme = calculerEcheance(suivi(null, "2026-12-01T06:00:00Z", { dernierConforme: false }), maintenant);
    expect(nonConforme).toEqual({ statut: "a_refaire" });
    expect(estUrgent(nonConforme)).toBe(true);
    expect(estUrgent({ statut: "jamais_fait" })).toBe(false);
  });

  it("met les retards en haut, les plus anciens d'abord", () => {
    const protocoles = [
      { nom: "terminé", ...suivi(null, "2026-12-01T06:00:00Z") },
      { nom: "dans 5 j", ...suivi(7, "2026-12-01T06:00:00Z") },
      { nom: "dans 1 j", ...suivi(2, "2026-12-02T06:00:00Z") },
      { nom: "jamais ponctuel", ...suivi(null, null) },
      { nom: "jamais ponctuel 2", ...suivi(null, null) },
      { nom: "à refaire", ...suivi(null, "2026-12-01T06:00:00Z", { dernierConforme: false }) },
      { nom: "retard 1 j", ...suivi(1, "2026-12-01T06:00:00Z") },
      { nom: "aujourd'hui", ...suivi(1, "2026-12-02T06:00:00Z") },
      { nom: "retard 9 j", ...suivi(1, "2026-11-23T06:00:00Z") },
      { nom: "jamais périodique", ...suivi(7, null) },
    ];
    expect(trierParEcheance(protocoles, maintenant).map((p) => p.nom)).toEqual([
      "retard 9 j",
      "jamais périodique",
      "retard 1 j",
      "à refaire",
      "aujourd'hui",
      "jamais ponctuel",
      "jamais ponctuel 2",
      "dans 1 j",
      "dans 5 j",
      "terminé",
    ]);
  });

  it("décrit l'échéance en clair", () => {
    expect(libelleEcheance({ statut: "jamais_fait" })).toBe("Jamais fait");
    expect(libelleEcheance({ statut: "termine" })).toBe("Fait (ponctuel)");
    expect(libelleEcheance({ statut: "a_refaire" })).toBe("À REFAIRE : dernière exécution non conforme");
    expect(libelleEcheance({ statut: "aujourdhui", date: "2026-12-03", jours: 0 })).toBe("À faire aujourd'hui (2026-12-03)");
    expect(libelleEcheance({ statut: "en_retard", date: "2026-12-02", jours: -1 })).toBe("EN RETARD de 1 jour (dû le 2026-12-02)");
    expect(libelleEcheance({ statut: "a_venir", date: "2026-12-06", jours: 3 })).toBe("À faire dans 3 jours (le 2026-12-06)");
  });

  it("formate un horodatage", () => {
    expect(formaterDate("2026-12-03T21:05:42.123Z")).toBe("2026-12-03 23:05 (heure du Namib)");
    expect(formaterDate("2026-12-31T22:00:00.000Z")).toBe("2027-01-01 00:00 (heure du Namib)");
  });
});
