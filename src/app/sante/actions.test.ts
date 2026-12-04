// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refresh } from "next/cache";
import { listerConstantes } from "@/lib/data/sante";
import { alertesRobotsActives, dernierEtatQrX16, historiqueRobots } from "@/lib/data/sante-robots";
import { fermerDb } from "@/lib/db/connexion";
import { enregistrer, signaler, traiter } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirection ${url}`);
  }),
}));

function formulaire(champs: [string, string][]) {
  const f = new FormData();
  for (const [cle, valeur] of champs) f.append(cle, valeur);
  return f;
}

beforeEach(() => {
  process.env.DB_PATH = ":memory:";
  vi.mocked(refresh).mockClear();
});
afterEach(() => {
  fermerDb();
  delete process.env.DB_PATH;
});

describe("action des constantes", () => {
  it("enregistre une saisie valide et revient sur la page sans message d'erreur", async () => {
    const champs: [string, string][] = [["frequenceCardiaque", "95"], ["eauLitres", "2"], ["symptomes", "crampes"], ["symptomes", "nausee"]];
    await expect(enregistrer(formulaire(champs))).rejects.toThrow(/^redirection \/sante$/);
    expect(listerConstantes()).toMatchObject([{ frequenceCardiaque: 95, eauLitres: 2, symptomes: ["nausee", "crampes"] }]);
    expect(refresh).toHaveBeenCalled();
  });

  it("enregistre un pouls mesuré par la caméra et refuse une source inconnue", async () => {
    const champs: [string, string][] = [["frequenceCardiaque", "72"], ["eauLitres", "3"]];
    await expect(enregistrer(formulaire([...champs, ["sourcePouls", "camera"]]))).rejects.toThrow(/^redirection \/sante$/);
    await expect(enregistrer(formulaire([...champs, ["sourcePouls", "montre"]]))).rejects.toThrow("erreur=saisie");
    expect(listerConstantes()).toMatchObject([{ frequenceCardiaque: 72, sourcePouls: "camera" }]);
  });

  it("garde la position après l'enregistrement", async () => {
    const champs: [string, string][] = [["frequenceCardiaque", "70"], ["eauLitres", "3"], ["lat", "-24.7"], ["lon", "15.4"]];
    await expect(enregistrer(formulaire(champs))).rejects.toThrow(/^redirection \/sante\?lat=-24\.7&lon=15\.4$/);
  });

  it("renvoie vers un message si la saisie est hors bornes, sans perdre la position", async () => {
    const champs: [string, string][] = [["frequenceCardiaque", "400"], ["eauLitres", "2"], ["lat", "-24.7"], ["lon", "15.4"]];
    await expect(enregistrer(formulaire(champs))).rejects.toThrow("redirection /sante?lat=-24.7&lon=15.4&erreur=saisie");
    expect(listerConstantes()).toHaveLength(0);
  });
});

describe("actions des robots", () => {
  const position: [string, string][] = [["lat", "-24.7"], ["lon", "15.4"]];
  const serpent: [string, string][] = [["robot", "CH2019"], ["type", "serpent"], ["zone", "nord-est"], ["gravite", "haute"], ["remarque", ""]];

  it("enregistre une alerte CH2019 à l'heure du serveur et revient sur le bloc des robots", async () => {
    await expect(signaler(formulaire([...serpent, ...position]))).rejects.toThrow(/^redirection \/sante\?lat=-24\.7&lon=15\.4#robots$/);
    const [alerte] = alertesRobotsActives();
    expect(alerte).toMatchObject({ robot: "CH2019", titre: "CH2019 : serpent, nord-est, gravité haute", rouge: true });
    expect(Date.now() - Date.parse(alerte.signale)).toBeLessThan(5000);
    expect(refresh).toHaveBeenCalled();
  });

  it("enregistre un état QrX16 avec son niveau de batterie", async () => {
    await expect(signaler(formulaire([["robot", "QrX16"], ["etat", "retour_camp"], ["batterie", "40"]]))).rejects.toThrow(/^redirection \/sante#robots$/);
    expect(dernierEtatQrX16()).toMatchObject({ etat: "retour_camp", batterie: 40 });
  });

  it("refuse un signalement invalide sans rien enregistrer", async () => {
    await expect(signaler(formulaire([["robot", "QrX16"], ["etat", "panne"], ["batterie", "150"], ...position]))).rejects.toThrow(
      /^redirection \/sante\?lat=-24\.7&lon=15\.4&erreur=robot#robots$/,
    );
    expect(dernierEtatQrX16()).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("acquitte une alerte une seule fois", async () => {
    await expect(signaler(formulaire(serpent))).rejects.toThrow();
    const [{ id }] = alertesRobotsActives();
    vi.mocked(refresh).mockClear();
    await expect(traiter(formulaire([["id", String(id)], ...position]))).rejects.toThrow(/^redirection \/sante\?lat=-24\.7&lon=15\.4#robots$/);
    expect(alertesRobotsActives()).toEqual([]);
    expect(historiqueRobots()).toMatchObject([{ id, motif: "traite" }]);
    expect(refresh).toHaveBeenCalledTimes(1);
    await expect(traiter(formulaire([["id", String(id)]]))).rejects.toThrow(/^redirection \/sante#robots$/);
    await expect(traiter(formulaire([["id", "abc"]]))).rejects.toThrow(/^redirection \/sante#robots$/);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
