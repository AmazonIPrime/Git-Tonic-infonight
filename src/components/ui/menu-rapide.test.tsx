import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CHANTIERS } from "@/components/navigation";
import { MenuRapide } from "./menu-rapide";

let chemin = "/trajet";
vi.mock("next/navigation", () => ({ usePathname: () => chemin }));

beforeAll(() => {
  // jsdom n'implémente ni showModal ni close : comportement minimal du dialog natif.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  // Ni la capture du pointeur.
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.open) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove("sombre");
});

const declencheur = () => document.querySelector<HTMLButtonElement>('[aria-controls="menu-rapide"]') as HTMLButtonElement;
const dialogue = () => document.getElementById("menu-rapide") as HTMLDialogElement;
/** Clic sur un lien sans laisser jsdom tenter une vraie navigation. */
const toucher = (el: HTMLElement) => el.addEventListener("click", (e) => e.preventDefault(), { once: true });

function ouvrir() {
  fireEvent.click(screen.getByRole("button", { name: "Ouvrir le menu" }));
  expect(dialogue().open).toBe(true);
}

function attendreFerme() {
  expect(dialogue().open).toBe(false);
  expect(declencheur()).toHaveAttribute("aria-expanded", "false");
  expect(declencheur()).toHaveAccessibleName("Ouvrir le menu");
}

describe("MenuRapide", () => {
  it("s'ouvre en boîte : bouton burger devenu « Fermer le menu », accueil et carte puis les chantiers, focus sur la première rangée", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    expect(declencheur()).toHaveAttribute("aria-expanded", "false");
    expect(declencheur()).toHaveAccessibleName("Ouvrir le menu");
    expect(declencheur()).toHaveClass("size-11");
    expect(dialogue().open).toBe(false);
    ouvrir();
    expect(declencheur()).toHaveAttribute("aria-expanded", "true");
    expect(declencheur()).toHaveAccessibleName("Fermer le menu");
    const liens = screen.getAllByRole("link");
    expect(liens.map((l) => l.getAttribute("href"))).toEqual(["/", "/carte", ...CHANTIERS.map((c) => c.href)]);
    expect(liens[0]).toHaveFocus();
    // Rangées sobres : titre seul, sans résumé ni pastille « Tu es ici ».
    expect(screen.queryByText("Carte, distance et dénivelé")).toBeNull();
    expect(screen.queryByText("Tu es ici")).toBeNull();
  });

  it("marque la page courante d'un fond creux et d'aria-current, une seule fois", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    const courant = screen.getByRole("link", { name: "Planifier un trajet" });
    expect(courant).toHaveAttribute("aria-current", "page");
    expect(courant.className).toContain("aria-[current=page]:bg-creux");
    expect(screen.getAllByRole("link").filter((l) => l.hasAttribute("aria-current"))).toHaveLength(1);
  });

  it("ancre la boîte sous le bouton, bord droit aligné, sans voile sombre", () => {
    render(<MenuRapide />);
    vi.spyOn(declencheur(), "getBoundingClientRect").mockReturnValue({ top: 8, bottom: 52, left: 330, right: 374, width: 44, height: 44, x: 330, y: 8, toJSON: () => ({}) });
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(390);
    ouvrir();
    expect(dialogue().style.top).toBe("60px");
    expect(dialogue().style.right).toBe("16px");
    expect(dialogue()).toHaveClass("origin-top-right", "backdrop:bg-transparent", "w-[min(17.5rem,calc(100vw-4.5rem))]");
    // La rotation du téléphone redéclenche la mesure.
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(844);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(dialogue().style.right).toBe("470px");
  });

  it("sur ordinateur, aligne la boîte sur le bouton malgré la gouttière de défilement (bloc conteneur lu sur la boîte)", () => {
    render(<MenuRapide />);
    // Bouton à 1176,5 px ; clientWidth annonce 1280 mais la boîte, à right: 104px, finit à 1161 : bloc conteneur à 1265 px.
    vi.spyOn(declencheur(), "getBoundingClientRect").mockReturnValue({ top: 10, bottom: 54, left: 1132.5, right: 1176.5, width: 44, height: 44, x: 1132.5, y: 10, toJSON: () => ({}) });
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1280);
    dialogue().style.right = "104px";
    vi.spyOn(dialogue(), "getBoundingClientRect").mockReturnValue({ top: 62, bottom: 516, left: 881, right: 1161, width: 280, height: 454, x: 881, y: 62, toJSON: () => ({}) });
    ouvrir();
    expect(dialogue().style.top).toBe("62px");
    expect(dialogue().style.right).toBe("89px");
  });

  it("porte l'interrupteur du mode sombre, qui bascule sans fermer le menu", async () => {
    render(<MenuRapide />);
    ouvrir();
    const bascule = screen.getByRole("switch", { name: "Mode sombre" });
    expect(dialogue()).toContainElement(bascule);
    expect(bascule).toHaveAttribute("aria-checked", "false");
    fireEvent.click(bascule);
    expect(document.documentElement).toHaveClass("sombre");
    await waitFor(() => expect(bascule).toHaveAttribute("aria-checked", "true"));
    expect(dialogue().open).toBe(true);
    fireEvent.click(bascule);
    expect(document.documentElement).not.toHaveClass("sombre");
  });

  it("reste ouvert au clic dans la boîte, se ferme au clic dehors et rend le focus au bouton", () => {
    render(<MenuRapide />);
    ouvrir();
    fireEvent.click(screen.getByRole("navigation", { name: "Navigation principale" }));
    expect(dialogue().open).toBe(true);
    // Clic sur le fond transparent : la cible est le dialog lui-même, hors de sa boîte.
    vi.spyOn(dialogue(), "getBoundingClientRect").mockReturnValue({ top: 60, bottom: 500, left: 94, right: 374, width: 280, height: 440, x: 94, y: 60, toJSON: () => ({}) });
    fireEvent.click(dialogue(), { clientX: 200, clientY: 380 });
    expect(dialogue().open).toBe(true);
    fireEvent.click(dialogue(), { clientX: 20, clientY: 700 });
    attendreFerme();
    expect(declencheur()).toHaveFocus();
  });

  it("se ferme par la croix, par Échap (cancel puis close natifs) et après le choix d'un lien", () => {
    render(<MenuRapide />);
    ouvrir();
    fireEvent.click(screen.getByRole("button", { name: "Fermer le menu" }));
    attendreFerme();

    ouvrir();
    act(() => {
      dialogue().dispatchEvent(new Event("cancel", { cancelable: true }));
      dialogue().close();
    });
    attendreFerme();

    ouvrir();
    const qg = screen.getByRole("link", { name: "Télé-assistance et QG" });
    toucher(qg);
    fireEvent.click(qg);
    attendreFerme();
  });

  it("se ferme aussi au choix de la page courante (le chemin ne change pas)", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    const courant = screen.getByRole("link", { name: "Planifier un trajet" });
    toucher(courant);
    fireEvent.click(courant);
    attendreFerme();
  });

  it("se ferme quand la page change, et met l'accueil en évidence à la racine", () => {
    chemin = "/";
    const { rerender } = render(<MenuRapide />);
    ouvrir();
    expect(screen.getByRole("link", { name: "Accueil" })).toHaveAttribute("aria-current", "page");
    chemin = "/qg";
    rerender(<MenuRapide />);
    attendreFerme();
  });

  it("sur une page inconnue (404), ne marque aucune page courante et place le focus sur la première rangée", () => {
    chemin = "/nimporte-quoi";
    render(<MenuRapide />);
    ouvrir();
    const liens = screen.getAllByRole("link");
    expect(liens.filter((l) => l.hasAttribute("aria-current"))).toHaveLength(0);
    expect(liens[0]).toHaveAttribute("href", "/");
    expect(liens[0]).toHaveFocus();
  });

  it("sur la carte (iconeSeule), garde 48 px comme ses voisins et marque la carte comme page courante", () => {
    chemin = "/carte";
    render(<MenuRapide iconeSeule />);
    expect(declencheur()).toHaveClass("size-12");
    ouvrir();
    expect(screen.getByRole("link", { name: "Carte" })).toHaveAttribute("aria-current", "page");
  });

  it("n'emploie aucune teinte d'accent sur le bouton ni dans la boîte", () => {
    render(<MenuRapide />);
    ouvrir();
    const classes = [declencheur(), dialogue(), ...dialogue().querySelectorAll("*")].map((e) => e.getAttribute("class") ?? "").join(" ");
    expect(classes).not.toMatch(/accent/);
  });

  it("ne fait rien si on le ferme déjà fermé", () => {
    render(<MenuRapide />);
    const fermeture = vi.fn();
    dialogue().addEventListener("close", fermeture);
    fireEvent.click(dialogue());
    expect(fermeture).not.toHaveBeenCalled();
  });
});

describe("MenuRapide au doigt", () => {
  // Horloge lente (200 ms par évènement) : seul l'écart compte ; la vitesse a son propre test.
  let horloge = 0;
  beforeEach(() => {
    horloge = 0;
    vi.spyOn(performance, "now").mockImplementation(() => (horloge += 200));
  });
  afterEach(() => vi.restoreAllMocks());
  const evt = (el: Element, type: "pointerDown" | "pointerMove" | "pointerUp" | "pointerCancel", x: number, y: number) =>
    fireEvent[type](el, { clientX: x, clientY: y, pointerId: 1, button: 0 });
  /** Glissement simulé : pose, un mouvement jusqu'au point, relâchement ; renvoie les positions intermédiaires. */
  function glisser(el: Element, de: [number, number], vers: [number, number], lever = true) {
    evt(el, "pointerDown", ...de);
    evt(el, "pointerMove", ...vers);
    if (lever) evt(el, "pointerUp", ...vers);
  }

  it("se ferme en glissant vers la droite, la boîte suivant le doigt", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    evt(dialogue(), "pointerDown", 100, 100);
    evt(dialogue(), "pointerMove", 130, 102);
    expect(dialogue().style.translate).toBe("30px 0px");
    expect(dialogue().style.transition).toBe("none");
    evt(dialogue(), "pointerMove", 190, 104);
    evt(dialogue(), "pointerUp", 190, 104);
    attendreFerme();
    // Le fondu se joue là où le doigt a laissé la boîte.
    expect(dialogue().style.translate).toBe("90px 0px");
    expect(dialogue().style.transition).not.toBe("none");
  });

  it("se ferme en glissant vers le haut", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    glisser(dialogue(), [100, 200], [102, 120]);
    attendreFerme();
    expect(dialogue().style.translate).toBe("0px -80px");
  });

  it("revient à sa place, sans se fermer, si le glissement est trop court", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    glisser(dialogue(), [100, 200], [126, 202]);
    expect(dialogue().open).toBe(true);
    expect(dialogue().style.translate).toBe("");
  });

  it("ne bouge pas vers la gauche ni vers le bas, et un toucher sur un lien reste un clic", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    glisser(dialogue(), [100, 100], [20, 102]);
    glisser(dialogue(), [100, 100], [102, 190]);
    expect(dialogue().open).toBe(true);
    expect(dialogue().style.translate).toBe("");
    const lien = screen.getAllByRole("link")[1];
    toucher(lien);
    evt(lien, "pointerDown", 10, 10);
    evt(lien, "pointerUp", 10, 10);
    fireEvent.click(lien);
    attendreFerme();
  });

  it("revient à sa place quand le système reprend le geste", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    evt(dialogue(), "pointerDown", 100, 100);
    evt(dialogue(), "pointerMove", 160, 100);
    expect(dialogue().style.translate).toBe("60px 0px");
    evt(dialogue(), "pointerCancel", 160, 100);
    expect(dialogue().style.translate).toBe("");
    expect(dialogue().open).toBe(true);
  });

  it("se rouvre à sa place après une fermeture au glissement", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    glisser(dialogue(), [100, 100], [200, 100]);
    attendreFerme();
    ouvrir();
    expect(dialogue().style.translate).toBe("");
  });

  it("garde le défilement vertical quand la boîte défile, et le glissement vers le haut quand elle tient", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    expect(dialogue()).toHaveClass("touch-none");
    fireEvent.click(screen.getByRole("button", { name: "Fermer le menu" }));
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
    ouvrir();
    expect(dialogue()).toHaveClass("touch-pan-y");
  });

  it("se ferme aussi sur un coup de pouce court mais vif", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    ouvrir();
    vi.spyOn(performance, "now").mockImplementation(() => (horloge += 5));
    glisser(dialogue(), [100, 100], [130, 100]);
    attendreFerme();
  });

  it("s'ouvre par un glissement vers la gauche depuis le bord droit, téléphone seulement", () => {
    chemin = "/trajet";
    render(<MenuRapide />);
    const bord = screen.getByTestId("bord-menu");
    expect(bord).toHaveAttribute("aria-hidden", "true");
    expect(bord).toHaveClass("md:hidden");
    glisser(bord, [388, 300], [370, 302]);
    expect(dialogue().open).toBe(false);
    glisser(bord, [388, 300], [388, 380]);
    glisser(bord, [388, 300], [400, 300]);
    expect(dialogue().open).toBe(false);
    glisser(bord, [388, 300], [330, 304]);
    expect(dialogue().open).toBe(true);
    // Ouvert, la zone du bord disparaît : le menu a la main.
    expect(screen.queryByTestId("bord-menu")).toBeNull();
  });
});
