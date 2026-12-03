import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import RootLayout, { metadata, viewport } from "./layout";

const etatChemin = vi.hoisted(() => ({ chemin: "/" }));
vi.mock("@/components/ui/polices", () => ({ geist: { variable: "police-geist" }, fraunces: { variable: "police-fraunces" } }));
vi.mock("next/navigation", () => ({ usePathname: () => etatChemin.chemin }));
// Les Server Actions du QG entraînent la base SQLite (node:sqlite) : hors d'un test de base, on les simule.
vi.mock("./qg/actions", () => ({ signalerBienEtre: vi.fn(), signalerRelanceSansReponse: vi.fn() }));

function page() {
  const html = renderToStaticMarkup(RootLayout({ children: <p>Contenu</p> } as LayoutProps<"/">));
  return new DOMParser().parseFromString(html, "text/html");
}

function rendre(contenu: string) {
  render(<RootLayout params={Promise.resolve({})}>{<p>{contenu}</p>}</RootLayout>, { container: document });
}

describe("layout racine", () => {
  afterEach(() => {
    localStorage.clear();
    etatChemin.chemin = "/";
    vi.restoreAllMocks();
  });

  it("pose la langue, les polices, l'accès direct au contenu, la barre et le menu", () => {
    const doc = page();
    const racine = doc.documentElement;
    expect(racine.getAttribute("lang")).toBe("fr");
    expect(racine.className).toContain("police-geist");
    expect(racine.className).toContain("police-fraunces");
    const evitement = [...doc.querySelectorAll("a")].find((a) => a.textContent === "Aller au contenu");
    expect(evitement?.getAttribute("href")).toBe("#contenu");
    expect(doc.querySelector("main#contenu")?.textContent).toBe("Contenu");
    const menu = doc.querySelector('button[aria-controls="menu-rapide"]');
    expect(menu?.getAttribute("aria-label")).toMatch(/menu/i);
    expect(doc.querySelector("dialog#menu-rapide")).not.toBeNull();
  });

  it("décrit l'appli et force le thème clair", () => {
    expect(metadata.title).toBe("Assistant explorateur");
    expect(viewport.colorScheme).toBe("light");
    expect(viewport.themeColor).toBe("#F5F2EA");
  });

  it("montre les commandes de surveillance sur la page QG", () => {
    etatChemin.chemin = "/qg";
    rendre("Télé-assistance");
    expect(screen.getByText("Télé-assistance")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Activer la surveillance active" })).toBeInTheDocument();
  });

  it("porte la surveillance active sur les autres pages, sans aucune commande", () => {
    etatChemin.chemin = "/cockpit";
    localStorage.setItem("qg-surveillance-active", "oui");
    rendre("Contenu du cockpit");
    expect(screen.getByText("Contenu du cockpit")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Activer la surveillance active" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Arrêter la surveillance" })).toBeNull();
    // Aucune commande de surveillance hors du QG : seule l'alerte plein écran apparaîtra (voir surveillance.test).
    expect(screen.queryByRole("region", { name: "Surveillance active" })).toBeNull();
  });
});
