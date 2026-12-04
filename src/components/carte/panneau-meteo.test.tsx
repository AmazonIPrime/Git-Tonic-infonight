import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pointMeteo } from "@/test/meteo-carte";
import { LegendeNuages, nuitSurLaZone, PanneauMeteo, resumeMeteo } from "./panneau-meteo";

const grille = (points = [pointMeteo(0, 0, { temperature: 20, ressenti: 19 }), pointMeteo(1, 1, { temperature: 24, ressenti: 23 })], manquants = 0) => ({
  pas: 1,
  points,
  manquants,
  enDirect: true,
});
/** Midi sur l'équateur (méridien 0) : il fait jour ; minuit : il fait nuit. */
const jour = { releveA: "2026-03-20T12:00:00Z" };
const nuit = { releveA: "2026-03-20T00:00:00Z" };

describe("LegendeNuages", () => {
  it("dit en une ligne les deux extrêmes du dégradé froid vers chaud, sans pastille par niveau", () => {
    render(<LegendeNuages />);
    const legende = screen.getByRole("img", { name: "Couleurs des nuages de chaleur : du bleu sous 5 °C au rouge sombre à partir de 45 °C" });
    expect(legende).toHaveTextContent("<5°");
    expect(legende).toHaveTextContent("45°+");
    expect(legende.querySelector("[style]")?.getAttribute("style")).toContain("linear-gradient");
  });
});

describe("PanneauMeteo", () => {
  it("montre les maxima en boîtes, la source et l'heure en une ligne, l'aide repliée, sans légende dans la feuille (elle est sur la carte)", () => {
    render(<PanneauMeteo meteo={{ etat: "ok", grille: grille(undefined, 2) }} />);
    expect(screen.queryByRole("status")).toBeNull();
    const maxima = screen.getByLabelText("Maxima de la zone visible");
    expect(maxima).toHaveTextContent(/Température max24\s°C/);
    expect(maxima).toHaveTextContent(/Rafales max25\skm\/h/);
    expect(maxima).not.toHaveTextContent("Pluie");
    expect(screen.getByText(/^Open-Meteo · \d{2}:\d{2} · 2 sans donnée$/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Couleurs des nuages de chaleur/)).toBeNull();
    const aide = screen.getByText("Comment lire");
    expect(aide.closest("details")).not.toHaveAttribute("open");
    fireEvent.click(aide);
    expect(screen.getByText(/au soleil, jusqu.à 8/)).toBeInTheDocument();
  });

  it("met l'alerte de chaleur en tête et la pluie quand il pleut", () => {
    render(<PanneauMeteo meteo={{ etat: "ok", grille: grille([pointMeteo(0, 0, { temperature: 45, precipitation: 0.6 })]) }} />);
    expect(screen.getByRole("status")).toHaveTextContent("1 point chaud (danger)");
    expect(screen.getByLabelText("Maxima de la zone visible")).toHaveTextContent(/Pluie max0,6\smm/);
  });

  it("écrit « nuit » au lieu d'un UV nul", () => {
    render(<PanneauMeteo meteo={{ etat: "ok", grille: grille([pointMeteo(0, 0, { uv: 0, ...nuit })]) }} />);
    expect(screen.getByLabelText("Maxima de la zone visible")).toHaveTextContent("UV max— nuit");
  });

  it("garde les dernières valeurs réelles hors ligne", () => {
    render(<PanneauMeteo meteo={{ etat: "hors-ligne", grille: grille() }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Hors ligne : derniers relevés reçus.");
    expect(screen.getByLabelText("Maxima de la zone visible")).toHaveTextContent(/Température max24\s°C/);
  });

  it.each([
    ["erreur", "Météo indisponible pour le moment."],
    ["trop-large", "Zone trop grande : zoome pour la météo."],
    ["chargement", "Mise à jour de la météo…"],
  ] as const)("affiche l'état %s sans inventer de valeur", (etat, message) => {
    render(<PanneauMeteo meteo={{ etat, grille: null }} />);
    expect(screen.getByRole("status")).toHaveTextContent(message);
    expect(screen.queryByText(/°C/)).toBeNull();
  });
});

describe("nuitSurLaZone", () => {
  it("ne dit nuit que si toutes les mailles sont dans la nuit", () => {
    expect(nuitSurLaZone([])).toBe(false);
    expect(nuitSurLaZone([pointMeteo(0, 0, nuit)])).toBe(true);
    expect(nuitSurLaZone([pointMeteo(0, 0, nuit), pointMeteo(0, 0, jour)])).toBe(false);
  });
});

describe("resumeMeteo", () => {
  const texte = (n: ReturnType<typeof resumeMeteo>) => render(<p>{n}</p>).container.textContent;

  it("résume la vue en une ligne, ou l'état sans donnée", () => {
    expect(texte(resumeMeteo({ etat: "attente", grille: null }))).toBe("Météo de la zone visible");
    expect(texte(resumeMeteo({ etat: "erreur", grille: grille([]) }))).toBe("Météo indisponible pour le moment.");
    expect(texte(resumeMeteo({ etat: "ok", grille: grille() }))).toBe("24° max · rafales 25\u00A0km/h · aucun point chaud");
  });

  it("met l'alerte en tête, à la couleur de son niveau", () => {
    const chauds = grille([pointMeteo(0, 0, { temperature: 45 }), pointMeteo(1, 1, { temperature: 46, rafales: 61.6 })]);
    const { container } = render(<p>{resumeMeteo({ etat: "ok", grille: chauds })}</p>);
    expect(container.textContent).toBe("2 points chauds (danger) · 46° max · rafales 62\u00A0km/h");
    expect(container.querySelector(".text-danger")).toHaveTextContent("2 points chauds (danger)");
  });
});
