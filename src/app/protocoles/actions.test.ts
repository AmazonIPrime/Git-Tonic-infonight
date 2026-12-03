// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ajouterProtocole,
  archiverProtocole,
  enregistrerExecution,
  listerExecutions,
  listerProtocoles,
  lireProtocole,
} from "@/lib/data/protocoles";
import { fermerDb } from "@/lib/db/connexion";
import { VALEURS_VIDES } from "@/lib/domain/protocoles";
import { archiver, creer, executer, modifier, supprimer } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirection ${url}`);
  }),
}));

/** Formulaire tel que le navigateur l'envoie à l'action. */
const formulaire = (champs: Record<string, string>) =>
  Object.entries(champs).reduce((f, [cle, valeur]) => {
    f.set(cle, valeur);
    return f;
  }, new FormData());

const creation = "2026-12-03T08:00:00.000Z";
const etatInitial = { erreur: null, valeurs: VALEURS_VIDES };

/** redirect() lève une exception de contrôle : on vérifie l'URL exacte de destination. */
async function redirigeVers(action: Promise<unknown>, url: string) {
  await expect(action).rejects.toThrow(new Error(`redirection ${url}`));
}

describe("actions des protocoles", () => {
  beforeEach(() => vi.stubEnv("DB_PATH", ":memory:"));
  afterEach(() => {
    fermerDb();
    vi.unstubAllEnvs();
  });

  it("crée un protocole saisi puis revient à la liste sans message d'erreur", async () => {
    const saisie = formulaire({ nom: "Bilan", categorie: "santé", periodicite: "1", etapes: "Pouls\nTension | < 14" });
    await redirigeVers(creer(etatInitial, saisie), "/protocoles");
    const [bilan] = listerProtocoles();
    expect(bilan).toMatchObject({ nom: "Bilan", periodiciteJours: 1, nombreEtapes: 2 });
    expect(Date.now() - Date.parse(bilan.creeLe)).toBeLessThan(60_000);
  });

  it("refuse une saisie en renvoyant la raison et le texte tapé", async () => {
    const tropDEtapes = { nom: " Bilan ", categorie: "santé", periodicite: "", etapes: "Pouls\n".repeat(31) };
    expect(await creer(etatInitial, formulaire(tropDEtapes))).toEqual({ erreur: "trop_etapes", valeurs: tropDEtapes });
    const tropEspace = { nom: "Bilan", categorie: "santé", periodicite: "400", etapes: "Pouls" };
    expect(await creer(etatInitial, formulaire(tropEspace))).toEqual({ erreur: "periodicite", valeurs: tropEspace });
    expect(listerProtocoles()).toEqual([]);
  });

  it("modifie un protocole, garde l'historique et renvoie les valeurs enregistrées", async () => {
    const id = ajouterProtocole({ nom: "Bilan", categorie: "santé", periodiciteJours: 1, etapes: [{ libelle: "Pouls", critere: null }] }, creation);
    const [pouls] = lireProtocole(id)?.etapes ?? [];
    enregistrerExecution({ protocoleId: id, date: creation, conforme: false, resultats: [{ etapeId: pouls.id, conforme: false, remarque: "120" }] });
    const saisie = { protocole: String(id), nom: " Bilan du soir ", categorie: "santé", periodicite: "", etapes: "Pouls au repos | < 100" };
    expect(await modifier(etatInitial, formulaire(saisie))).toEqual({
      erreur: null,
      valeurs: { nom: "Bilan du soir", categorie: "santé", periodicite: "", etapes: "Pouls au repos | < 100" },
    });
    expect(lireProtocole(id)).toMatchObject({ nom: "Bilan du soir", periodiciteJours: null, etapes: [{ libelle: "Pouls au repos" }] });
    expect(listerExecutions(id)[0].nonConformes).toEqual([{ libelle: "Pouls", remarque: "120" }]);
    const refusee = { ...saisie, etapes: "" };
    expect(await modifier(etatInitial, formulaire(refusee))).toEqual({
      erreur: "etapes",
      valeurs: { nom: " Bilan du soir ", categorie: "santé", periodicite: "", etapes: "" },
    });
    await redirigeVers(modifier(etatInitial, formulaire({ ...saisie, protocole: "abc" })), "/protocoles");
    await redirigeVers(modifier(etatInitial, formulaire({ ...saisie, protocole: "999" })), "/protocoles?protocole=999");
  });

  it("refuse de modifier un protocole archivé et renvoie sur sa page", async () => {
    const id = ajouterProtocole({ nom: "Camp", categorie: "camp", periodiciteJours: 1, etapes: [{ libelle: "Tour", critere: null }] }, creation);
    archiverProtocole(id, true);
    const saisie = { protocole: String(id), nom: "Camp du soir", categorie: "camp", periodicite: "1", etapes: "Ronde" };
    await redirigeVers(modifier(etatInitial, formulaire(saisie)), `/protocoles?protocole=${id}`);
    expect(lireProtocole(id)).toMatchObject({ nom: "Camp", etapes: [{ libelle: "Tour" }] });
  });

  it("enregistre une exécution étape par étape puis revient sur le protocole", async () => {
    const etapes = [{ libelle: "Pouls", critere: null }, { libelle: "Tension", critere: "< 14" }];
    const id = ajouterProtocole({ nom: "Bilan", categorie: "santé", periodiciteJours: 1, etapes }, creation);
    const [pouls, tension] = lireProtocole(id)?.etapes.map((e) => e.id) ?? [];
    const affichees = { protocole: String(id), etapes: `${pouls},${tension}` };
    const releve = { ...affichees, [`etat-${pouls}`]: "conforme", [`etat-${tension}`]: "non_conforme", [`remarque-${tension}`]: "15" };
    await redirigeVers(executer(formulaire(releve)), `/protocoles?protocole=${id}`);
    expect(listerExecutions(id)).toMatchObject([{ conforme: false, nonConformes: [{ libelle: "Tension", remarque: "15" }] }]);
    await redirigeVers(executer(formulaire({ ...affichees, [`etat-${pouls}`]: "conforme" })), `/protocoles?protocole=${id}&erreur=execution`);
    for (const protocole of ["999", "abc"]) await redirigeVers(executer(formulaire({ protocole })), "/protocoles");
    expect(listerExecutions(id)).toHaveLength(1);
  });

  it("refuse une exécution affichée avant une modification des étapes, sans rien enregistrer", async () => {
    const etapes = [{ libelle: "Pouls", critere: null }, { libelle: "Tension", critere: null }];
    const id = ajouterProtocole({ nom: "Bilan", categorie: "santé", periodiciteJours: 1, etapes }, creation);
    const [pouls, tension] = lireProtocole(id)?.etapes.map((e) => e.id) ?? [];
    const releve = { protocole: String(id), etapes: `${pouls},${tension}`, [`etat-${pouls}`]: "conforme", [`etat-${tension}`]: "conforme" };
    const modification = { protocole: String(id), nom: "Bilan", categorie: "santé", periodicite: "1", etapes: "Tension\nPouls" };
    await modifier(etatInitial, formulaire(modification));
    await redirigeVers(executer(formulaire(releve)), `/protocoles?protocole=${id}&erreur=protocole_modifie`);
    expect(listerExecutions(id)).toEqual([]);
  });

  it("archive un protocole vers la liste et le réactive sur place, sans exécution pendant l'archivage", async () => {
    const id = ajouterProtocole({ nom: "Camp", categorie: "camp", periodiciteJours: 1, etapes: [{ libelle: "Tour", critere: null }] }, creation);
    await redirigeVers(archiver(formulaire({ protocole: String(id), archive: "oui" })), "/protocoles");
    expect(lireProtocole(id)?.archive).toBe(true);
    await redirigeVers(executer(formulaire({ protocole: String(id) })), `/protocoles?protocole=${id}`);
    expect(listerExecutions(id)).toEqual([]);
    await redirigeVers(archiver(formulaire({ protocole: String(id), archive: "non" })), `/protocoles?protocole=${id}`);
    expect(lireProtocole(id)?.archive).toBe(false);
    await redirigeVers(archiver(formulaire({ protocole: "abc", archive: "oui" })), "/protocoles");
    expect(lireProtocole(id)?.archive).toBe(false);
  });

  it("supprime un protocole puis revient à la liste", async () => {
    const id = ajouterProtocole({ nom: "Camp", categorie: "camp", periodiciteJours: null, etapes: [{ libelle: "Tour", critere: null }] }, creation);
    await redirigeVers(supprimer(formulaire({ protocole: "abc" })), "/protocoles");
    expect(listerProtocoles()).toHaveLength(1);
    await redirigeVers(supprimer(formulaire({ protocole: String(id) })), "/protocoles");
    expect(listerProtocoles()).toEqual([]);
  });
});
