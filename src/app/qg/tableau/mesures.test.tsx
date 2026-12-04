import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { etatDeTest } from "./etat-de-test";
import { Mesures } from "./mesures";

function boite(nom: string) {
  return screen.getByRole("region", { name: nom });
}

describe("mesures du QG", () => {
  it("dit honnêtement quand rien n'a été reçu", () => {
    render(<Mesures etat={etatDeTest()} />);
    expect(boite("Dernier signe de vie")).toHaveTextContent("Aucun");
    expect(boite("Téléphone de l'explorateur")).toHaveTextContent("Jamais connecté");
    expect(boite("Risque de coup de chaleur")).toHaveTextContent("Pas encore calculé");
    expect(boite("Vigilance (temps de réaction)")).toHaveTextContent("Aucun test");
    expect(boite("Robots QrX16 et CH2019")).toHaveTextContent("Aucune alerte");
    expect(boite("Contacts d'urgence")).toHaveTextContent("Aucun contact transmis");
  });

  it("montre les valeurs reçues", () => {
    render(
      <Mesures
        etat={etatDeTest({
          dernierSigne: { type: "checkin", date: "2026-12-04T00:55:00.000Z", minutesDepuis: 5 },
          telephone: {
            dernierBattement: "2026-12-04T00:58:00.000Z",
            minutesDepuisBattement: 2,
            batterie: { niveau: 0.62, enCharge: false, mesureeLe: "2026-12-04T00:58:00.000Z" },
            pause: { depuis: "2026-12-04T00:30:00.000Z", jusqua: "2026-12-04T06:00:00.000Z" },
          },
          chaleur: { niveau: "élevé", titre: "Risque élevé", reporter: true, recommandation: "Reporter le départ.", calculeLe: "2026-12-04T00:45:00.000Z" },
          vigilance: {
            serie: [
              { date: "2026-12-04T00:10:00.000Z", tempsMedianMs: 320, niveau: "bonne" },
              { date: "2026-12-04T00:40:00.000Z", tempsMedianMs: 480, niveau: "moyenne" },
            ],
            dernier: { date: "2026-12-04T00:40:00.000Z", tempsMedianMs: 480, niveau: "moyenne" },
            moyenneMs: 400,
            ecartPourcent: 20,
            ralentissement: true,
          },
          robots: [
            { id: 1, robot: "CH2019", signale: "2026-12-04T00:20:00.000Z", titre: "Serpent près du camp", gravite: "haute", rouge: true, ancienne: false },
            { id: 2, robot: "QrX16", signale: "2026-12-04T00:21:00.000Z", titre: "Batterie faible", gravite: "moyenne", rouge: false, ancienne: false },
          ] as never,
          contacts: { liste: [{ nom: "Hakim", telephone: "+33 6 12 34 56 78" }], misAJourLe: "2026-12-04T00:00:00.000Z" },
        })}
      />,
    );
    expect(boite("Dernier signe de vie")).toHaveTextContent("il y a 5 min");
    expect(boite("Dernier signe de vie")).toHaveTextContent("« Je vais bien »");
    expect(boite("Téléphone de l'explorateur")).toHaveTextContent("62 %, sur batterie");
    expect(boite("Téléphone de l'explorateur")).toHaveTextContent("Dernier envoi il y a 2 min");
    expect(boite("Téléphone de l'explorateur")).toHaveTextContent("En pause jusqu'à");
    expect(boite("Risque de coup de chaleur")).toHaveTextContent("élevé");
    expect(boite("Risque de coup de chaleur")).toHaveTextContent("Reporter le départ.");
    expect(boite("Vigilance (temps de réaction)")).toHaveTextContent("480 ms");
    expect(boite("Vigilance (temps de réaction)")).toHaveTextContent("20 % plus lent que sa moyenne de 400 ms");
    expect(within(boite("Vigilance (temps de réaction)")).getByRole("img")).toBeInTheDocument();
    expect(boite("Robots QrX16 et CH2019")).toHaveTextContent("2 alertes");
    expect(boite("Robots QrX16 et CH2019")).toHaveTextContent("Serpent près du camp");
    expect(screen.getByRole("link", { name: "Appeler Hakim (+33 6 12 34 56 78)" })).toHaveAttribute("href", "tel:+33612345678");
    expect(boite("Contacts d'urgence")).toHaveTextContent("Liste reçue le");
  });

  it("ne suppose ni batterie ni chaleur quand le navigateur ou les données manquent", () => {
    render(
      <Mesures
        etat={etatDeTest({
          telephone: { dernierBattement: "2026-12-04T00:58:00.000Z", minutesDepuisBattement: null, batterie: null, pause: null },
          chaleur: { niveau: null, titre: "Données insuffisantes", reporter: false, recommandation: null, calculeLe: "2026-12-04T00:45:00.000Z" },
          vigilance: {
            serie: [{ date: "2026-12-04T00:40:00.000Z", tempsMedianMs: 300, niveau: "bonne" }],
            dernier: { date: "2026-12-04T00:40:00.000Z", tempsMedianMs: 300, niveau: "bonne" },
            moyenneMs: null,
            ecartPourcent: null,
            ralentissement: false,
          },
          robots: [{ id: 1, robot: "CH2019", signale: "2026-12-04T00:20:00.000Z", titre: "Intrusion", gravite: "basse", rouge: false, ancienne: false }] as never,
          contacts: { liste: [{ nom: "A", telephone: "0612345678" }, { nom: "B", telephone: "0698765432" }], misAJourLe: null },
        })}
      />,
    );
    expect(boite("Téléphone de l'explorateur")).toHaveTextContent("Batterie indisponible");
    expect(boite("Téléphone de l'explorateur")).toHaveTextContent("ne donne pas le niveau de batterie");
    expect(boite("Risque de coup de chaleur")).toHaveTextContent("Données insuffisantes");
    expect(boite("Vigilance (temps de réaction)")).toHaveTextContent("Moyenne personnelle disponible après 4 tests.");
    expect(boite("Robots QrX16 et CH2019")).toHaveTextContent("1 alerte");
    expect(boite("Contacts d'urgence")).toHaveTextContent("2 contacts");
  });
});
