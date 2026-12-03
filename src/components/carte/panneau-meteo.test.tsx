import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pointMeteo } from "@/test/meteo-carte";
import { PanneauMeteo, resumeMeteo } from "./panneau-meteo";

const grille = (points = [pointMeteo(0, 0), pointMeteo(1, 1, { temperature: 31 })], manquants = 0) => ({ pas: 1, points, manquants, enDirect: true });

describe("PanneauMeteo", () => {
  it("dit clairement qu'aucune zone n'est dangereuse et cite la source avec l'heure", () => {
    render(<PanneauMeteo meteo={{ etat: "ok", grille: grille(undefined, 2) }} choisi={null} />);
    expect(screen.getByText("Aucune zone en danger de chaleur dans la vue.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(/Open-Meteo, reçu à \d{2}:\d{2} · 2 maille\(s\) sans donnée/)).toBeInTheDocument();
  });

  it("garde les dernières valeurs réelles hors ligne", () => {
    render(<PanneauMeteo meteo={{ etat: "hors-ligne", grille: grille() }} choisi={null} />);
    expect(screen.getByRole("status")).toHaveTextContent("Hors ligne : dernières valeurs réelles reçues");
    expect(screen.getByLabelText("Maxima de la zone visible")).toHaveTextContent("Température max31 °C");
  });

  it.each([
    ["erreur", "Météo indisponible pour le moment."],
    ["trop-large", "Zone trop grande : zoome pour afficher la météo."],
    ["chargement", "Mise à jour de la météo…"],
  ] as const)("affiche l'état %s sans inventer de valeur", (etat, message) => {
    render(<PanneauMeteo meteo={{ etat, grille: null }} choisi={null} />);
    expect(screen.getByRole("status")).toHaveTextContent(message);
    expect(screen.queryByText(/°C/)).toBeNull();
  });
});

describe("resumeMeteo", () => {
  it("résume la vue en une ligne, ou l'état sans donnée", () => {
    expect(resumeMeteo({ etat: "attente", grille: null })).toBe("Météo de la zone visible");
    expect(resumeMeteo({ etat: "erreur", grille: grille([]) })).toBe("Météo indisponible pour le moment.");
    const chauds = grille([pointMeteo(0, 0, { temperature: 45 }), pointMeteo(1, 1, { temperature: 46, rafales: 61.6 })]);
    expect(resumeMeteo({ etat: "ok", grille: chauds })).toBe("Jusqu'à 46 °C · 2 points chauds · rafales 62 km/h");
  });
});
