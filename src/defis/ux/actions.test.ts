// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { ajouterEquipement, listerEquipements, supprimerEquipement } from "@/lib/data/sortie";
import { repondre, reposer, tirer } from "./actions";
import { lireCarteEnMain, listerObservations } from "./donnees";
import { baseEnMemoire } from "./outils-base-test";
import { lireTable } from "./table";
import { eau, formulaire, radio } from "./outils-test";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const sortie = { heures: "2", difficulte: "facile" };

describe("actions du tirage", () => {
  baseEnMemoire();

  it("ne tire rien sans carte à tirer", async () => {
    await tirer(formulaire({}));
    expect(lireCarteEnMain()).toBeNull();
  });

  it("tire une carte et la garde tant qu'on n'a pas répondu", async () => {
    ajouterEquipement(radio);
    await tirer(formulaire(sortie));
    const premiere = lireCarteEnMain();
    expect(premiere).not.toBeNull();
    await tirer(formulaire(sortie));
    expect(lireCarteEnMain()).toEqual(premiere);
    await reposer();
    expect(lireCarteEnMain()).toBeNull();
    expect(listerObservations()).toEqual([]);
  });

  it("ne remplace pas une carte d'alerte en main quand la sortie n'est plus indiquée", async () => {
    ajouterEquipement(eau);
    await tirer(formulaire(sortie));
    const alerte = lireCarteEnMain();
    expect(alerte?.cle).toMatch(/^alerte:/);
    await tirer(formulaire({}));
    expect(lireCarteEnMain()).toEqual(alerte);
    expect(lireTable(null).enAttente).toBe(true);
    expect(lireTable({ heures: 2, difficulte: "facile" }).enMain?.carte.cle).toBe(alerte?.cle);
  });

  it("enregistre la réponse à la carte en main, une seule fois", async () => {
    ajouterEquipement(eau);
    await tirer(formulaire({}));
    const numero = String(lireCarteEnMain()!.numero);
    await repondre(formulaire({ numero, resultat: "peut-être" }));
    await repondre(formulaire({ numero: "999", resultat: "conforme" }));
    expect(listerObservations()).toEqual([]);
    await repondre(formulaire({ numero, resultat: "probleme" }));
    await repondre(formulaire({ numero, resultat: "probleme" }));
    expect(listerObservations()).toMatchObject([{ probleme: true }]);
  });

  it("refuse la réponse si l'équipement a été retiré entre-temps", async () => {
    ajouterEquipement(eau);
    await tirer(formulaire({}));
    const numero = String(lireCarteEnMain()!.numero);
    supprimerEquipement(listerEquipements()[0].id);
    await repondre(formulaire({ numero, resultat: "conforme" }));
    expect(listerObservations()).toEqual([]);
  });
});
