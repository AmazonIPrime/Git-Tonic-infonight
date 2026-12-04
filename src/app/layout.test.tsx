import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import RootLayout, { metadata, viewport } from "./layout";

vi.mock("@/components/ui/polices", () => ({ geist: { variable: "police-geist" }, fraunces: { variable: "police-fraunces" } }));
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

function page() {
  const html = renderToStaticMarkup(RootLayout({ children: <p>Contenu</p> } as LayoutProps<"/">));
  return new DOMParser().parseFromString(html, "text/html");
}

describe("layout racine", () => {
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
});
