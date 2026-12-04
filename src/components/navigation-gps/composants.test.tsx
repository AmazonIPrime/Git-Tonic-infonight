import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AnnonceNavigation } from "./annonce-navigation";
import { BandeauNavigation } from "./bandeau-navigation";
import { EcranArrivee } from "./ecran-arrivee";
import { FlecheDirection } from "./fleche";
import { PiedNavigation } from "./pied-navigation";
import type { VueNavigation } from "./use-navigation";

/** Vue de navigation factice (en route vers le puits, cap mesuré). */
function vue(v: Partial<VueNavigation> = {}): VueNavigation {
  return {
    statut: "en-route",
    instruction: { genre: "cap", texte: "Cap 245° sud-ouest", distanceM: 1234, cap: 245 },
    nomCible: "Puits de Sesriem",
    angleFleche: 30,
    repereFleche: "telephone",
    consigne: "légèrement à droite",
    ecartM: 8,
    distanceRestanteM: 5400,
    progression: 0.42,
    estimation: { dureeS: 3900, heure: new Date(2026, 11, 4, 15, 5), source: "mesuree" },
    annonce: "",
    numeroAnnonce: 0,
    erreurGps: null,
    sourceCap: "boussole",
    ...v,
  };
}

const rotation = (el: Element) => (el as SVGElement).style.transform;

describe("BandeauNavigation", () => {
  it("affiche la flèche, la distance, l'instruction et la prochaine étape", () => {
    render(<BandeauNavigation vue={vue()} surRecalculer={vi.fn()} />);
    expect(screen.getByRole("region", { name: "Navigation" })).toBeInTheDocument();
    expect(screen.getByText("1,2 km")).toBeInTheDocument();
    expect(screen.getByText("Cap 245° sud-ouest")).toBeInTheDocument();
    expect(screen.getByText("Vers Puits de Sesriem")).toBeInTheDocument();
    expect(screen.getByText("Légèrement à droite")).toBeInTheDocument();
    const fleche = screen.getByRole("img", { name: "Direction : légèrement à droite" });
    expect(rotation(fleche)).toBe("rotate(30deg)");
    expect(screen.queryByText(/nord en haut/)).not.toBeInTheDocument();
  });

  it("prévient quand la flèche est orientée nord en haut, faute de boussole", () => {
    render(<BandeauNavigation vue={vue({ repereFleche: "nord", consigne: null, angleFleche: -15, nomCible: null })} surRecalculer={vi.fn()} />);
    expect(screen.getByRole("img", { name: "Direction : cap 345°, nord en haut" })).toBeInTheDocument();
    expect(screen.getByText(/Boussole indisponible/)).toBeInTheDocument();
    expect(screen.queryByText(/^Vers /)).not.toBeInTheDocument();
  });

  it("reste lisible sans instruction ni flèche", () => {
    render(<BandeauNavigation vue={vue({ instruction: null, angleFleche: null, nomCible: null, consigne: null })} surRecalculer={vi.fn()} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Navigation" })).toBeInTheDocument();
  });

  it("passe en prudence hors itinéraire et propose de recalculer", () => {
    const surRecalculer = vi.fn();
    render(<BandeauNavigation vue={vue({ statut: "hors-itineraire", ecartM: 123 })} surRecalculer={surRecalculer} />);
    expect(screen.getByText(/Hors itinéraire, 120 m/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Recalculer depuis ici" }));
    expect(surRecalculer).toHaveBeenCalledTimes(1);
  });

  it("bloque le bouton pendant le recalcul", () => {
    render(<BandeauNavigation vue={vue({ statut: "hors-itineraire", ecartM: null, angleFleche: null })} surRecalculer={vi.fn()} recalculEnCours />);
    expect(screen.getByRole("button", { name: "Calcul en cours…" })).toBeDisabled();
    expect(screen.getByText(/Hors itinéraire, 0 m/)).toBeInTheDocument();
  });

  it("attend le GPS, ou dit pourquoi il manque", () => {
    const { rerender } = render(<BandeauNavigation vue={vue({ statut: "attente" })} surRecalculer={vi.fn()} />);
    expect(screen.getByText("Recherche du signal GPS…")).toBeInTheDocument();
    rerender(<BandeauNavigation vue={vue({ statut: "attente", erreurGps: "Localisation refusée : autorise-la dans le navigateur." })} surRecalculer={vi.fn()} />);
    expect(screen.getByText(/Localisation refusée/)).toBeInTheDocument();
  });

  it("prévient que les indications datent quand le GPS décroche en route", () => {
    const erreur = "Le GPS met trop de temps à répondre.";
    const { rerender } = render(<BandeauNavigation vue={vue({ erreurGps: erreur })} surRecalculer={vi.fn()} />);
    expect(screen.getByText(erreur, { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/dernière position connue/)).toBeInTheDocument();
    rerender(<BandeauNavigation vue={vue({ statut: "hors-itineraire", erreurGps: erreur })} surRecalculer={vi.fn()} />);
    expect(screen.getByText(erreur, { exact: false })).toBeInTheDocument();
    rerender(<BandeauNavigation vue={vue()} surRecalculer={vi.fn()} />);
    expect(screen.queryByText(/dernière position connue/)).not.toBeInTheDocument();
  });

  it("se pose sous la barre de l'appli (nom et menu restent accessibles) et accueille un complément", () => {
    const { container } = render(<BandeauNavigation vue={vue()} surRecalculer={vi.fn()} complement={<p>Nouvel itinéraire en calcul…</p>} />);
    expect(container.firstElementChild).toHaveClass("top-(--hauteur-barre)");
    expect(container.firstElementChild).not.toHaveClass("top-0");
    expect(screen.getByText("Nouvel itinéraire en calcul…")).toBeInTheDocument();
  });

  it("disparaît à l'arrivée", () => {
    const { container } = render(<BandeauNavigation vue={vue({ statut: "arrive" })} surRecalculer={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("FlecheDirection", () => {
  it("tourne par le plus court chemin de part et d'autre du nord", () => {
    const { rerender } = render(<FlecheDirection angle={350} libelle="Direction" />);
    const fleche = screen.getByRole("img", { name: "Direction" });
    expect(rotation(fleche)).toBe("rotate(350deg)");
    rerender(<FlecheDirection angle={10} libelle="Direction" />);
    expect(rotation(fleche)).toBe("rotate(370deg)");
    rerender(<FlecheDirection angle={10} libelle="Direction" />);
    expect(rotation(fleche)).toBe("rotate(370deg)");
    expect(fleche.getAttribute("class")).toContain("motion-safe:transition-transform");
  });
});

describe("FlecheDirection : angle invalide", () => {
  it("ne boucle pas sur un angle non numérique", () => {
    const { rerender } = render(<FlecheDirection angle={10} libelle="Direction" />);
    rerender(<FlecheDirection angle={Number.NaN} libelle="Direction" />);
    expect(rotation(screen.getByRole("img", { name: "Direction" }))).toBe("rotate(10deg)");
  });
});

describe("PiedNavigation", () => {
  it("affiche le reste, la durée, l'heure d'arrivée et la progression", () => {
    const surQuitter = vi.fn();
    render(<PiedNavigation vue={vue()} surQuitter={surQuitter} />);
    expect(screen.getByText("5,4 km")).toBeInTheDocument();
    expect(screen.getByText("1 h 05")).toBeInTheDocument();
    expect(screen.getByText("15 h 05")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Progression" })).toHaveAttribute("aria-valuenow", "42");
    expect(screen.getByText("Durée à ton allure actuelle.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quitter" }));
    expect(surQuitter).toHaveBeenCalledTimes(1);
  });

  it("pose une action à côté de « Quitter » (ajouter une étape en route)", () => {
    render(<PiedNavigation vue={vue()} surQuitter={vi.fn()} ajout={<button type="button">Ajouter une étape</button>} />);
    expect(screen.getByRole("button", { name: "Ajouter une étape" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitter" })).toBeInTheDocument();
    expect(screen.getByText("Durée à ton allure actuelle.")).toBeInTheDocument();
  });

  it("dit d'où vient la durée prévue", () => {
    render(<PiedNavigation vue={vue({ estimation: { dureeS: 600, heure: new Date(2026, 11, 4, 9, 0), source: "theorique" }, progression: 1.4 })} surQuitter={vi.fn()} />);
    expect(screen.getByText(/pas prévu/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  });

  it("n'invente rien quand les mesures manquent", () => {
    render(<PiedNavigation vue={vue({ estimation: null, distanceRestanteM: null, progression: -1 })} surQuitter={vi.fn()} />);
    expect(screen.getAllByText("inconnue")).toHaveLength(3);
    expect(screen.getByText(/Durée inconnue/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });
});

describe("EcranArrivee", () => {
  it("annonce l'arrivée et termine la navigation", () => {
    const surTerminer = vi.fn();
    render(<EcranArrivee nomArrivee="Sesriem" surTerminer={surTerminer} />);
    expect(screen.getByRole("region", { name: "Tu es arrivé" })).toBeInTheDocument();
    expect(screen.getByText("Sesriem")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Terminer" }));
    expect(surTerminer).toHaveBeenCalledTimes(1);
  });

  it("se passe du nom de l'arrivée", () => {
    render(<EcranArrivee surTerminer={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Tu es arrivé" })).toBeInTheDocument();
  });
});

describe("AnnonceNavigation", () => {
  const TEXTE = "Hors itinéraire. Reviens vers la ligne ou recalcule.";

  it("expose la dernière alerte aux lecteurs d'écran", () => {
    render(<AnnonceNavigation texte={TEXTE} numero={1} />);
    const zone = screen.getByText(TEXTE).parentElement;
    expect(zone).toHaveAttribute("aria-live", "assertive");
    expect(zone).toHaveAttribute("aria-atomic", "true");
  });

  it("remplace le texte à chaque nouvelle alerte, même identique", () => {
    const { rerender } = render(<AnnonceNavigation texte={TEXTE} numero={1} />);
    const avant = screen.getByText(TEXTE);
    rerender(<AnnonceNavigation texte={TEXTE} numero={1} />);
    expect(screen.getByText(TEXTE)).toBe(avant);
    rerender(<AnnonceNavigation texte={TEXTE} numero={2} />);
    expect(screen.getByText(TEXTE)).not.toBe(avant);
  });
});
