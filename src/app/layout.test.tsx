import { cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import RootLayout, { metadata, viewport } from "./layout";

const etatChemin = vi.hoisted(() => ({ chemin: "/" }));
vi.mock("@/components/ui/polices", () => ({ geist: { variable: "police-geist" }, fraunces: { variable: "police-fraunces" } }));
vi.mock("next/navigation", () => ({ usePathname: () => etatChemin.chemin }));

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

  it("monte la télé-assistance : rien sur le tableau de bord du QG, la pastille ailleurs", () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("hors ligne"))));
    etatChemin.chemin = "/qg";
    rendre("Star Command");
    expect(screen.getByText("Star Command")).toBeInTheDocument();
    // Les commandes de la télé-assistance vivent sur /qg/telephone : plus rien dans le layout.
    expect(screen.queryByRole("button", { name: "Activer la surveillance active" })).toBeNull();
    expect(screen.queryByRole("link", { name: /Télé-assistance/ })).toBeNull();
    cleanup();
    etatChemin.chemin = "/cockpit";
    rendre("Contenu du cockpit");
    expect(screen.getByRole("link", { name: /Télé-assistance inactive/ }).getAttribute("href")).toBe("/qg/telephone");
    vi.unstubAllGlobals();
  });

  it("ne rend aucune pastille au rendu serveur (l'état vit sur le téléphone)", () => {
    etatChemin.chemin = "/cockpit";
    expect(page().querySelector('a[href="/qg/telephone"]')).toBeNull();
  });
});
