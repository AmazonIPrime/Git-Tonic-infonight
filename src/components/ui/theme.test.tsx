import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoutonTheme, MARQUEUR, SCRIPT_THEME, ScriptTheme, useTheme } from "./theme";

const racine = () => document.documentElement;
const marqueur = () => document.getElementById(MARQUEUR);
const bouton = () => screen.getByRole("switch", { name: "Mode sombre" });

function poserMetaCouleur(): HTMLMetaElement {
  const meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.content = "#F5F2EA";
  document.head.append(meta);
  return meta;
}

/** Affiche le thème lu par le crochet, pour vérifier qu'il suit la classe de <html>. */
function Temoin() {
  const { theme } = useTheme();
  return <p>{theme}</p>;
}

beforeEach(() => {
  localStorage.clear();
  racine().classList.remove("sombre");
  marqueur()?.remove();
});

afterEach(() => {
  vi.restoreAllMocks();
  document.head.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
});

describe("BoutonTheme", () => {
  it("est clair par défaut, bascule en sombre et retour, et mémorise le choix", async () => {
    const meta = poserMetaCouleur();
    render(<BoutonTheme />);
    expect(bouton()).toHaveAttribute("aria-checked", "false");
    expect(bouton()).toHaveClass("min-h-11.5");
    expect(bouton().className).not.toMatch(/accent/);

    fireEvent.click(bouton());
    expect(racine()).toHaveClass("sombre");
    expect(localStorage.getItem("theme")).toBe("sombre");
    expect(meta.content).toBe("#0f1012");
    // L'état suit la classe de <html> par un MutationObserver (notifié en micro-tâche).
    await waitFor(() => expect(bouton()).toHaveAttribute("aria-checked", "true"));

    fireEvent.click(bouton());
    expect(racine()).not.toHaveClass("sombre");
    expect(localStorage.getItem("theme")).toBe("clair");
    expect(meta.content).toBe("#f4f5f7");
    await waitFor(() => expect(bouton()).toHaveAttribute("aria-checked", "false"));
  });

  it("bascule quand même si le stockage est bloqué (pour la visite en cours)", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("bloqué", "SecurityError");
    });
    render(<BoutonTheme />);
    fireEvent.click(bouton());
    expect(racine()).toHaveClass("sombre");
    await waitFor(() => expect(bouton()).toHaveAttribute("aria-checked", "true"));
  });
});

describe("useTheme", () => {
  it("suit la classe de <html> posée ailleurs (script, autre composant)", async () => {
    render(<Temoin />);
    expect(screen.getByText("clair")).toBeInTheDocument();
    act(() => racine().classList.add("sombre"));
    await waitFor(() => expect(screen.getByText("sombre")).toBeInTheDocument());
  });

  it("applique le choix fait dans un autre onglet et ignore les autres clés", async () => {
    render(<Temoin />);
    act(() => {
      globalThis.dispatchEvent(new StorageEvent("storage", { key: "autre", newValue: "sombre" }));
    });
    expect(racine()).not.toHaveClass("sombre");
    act(() => {
      globalThis.dispatchEvent(new StorageEvent("storage", { key: "theme", newValue: "sombre" }));
    });
    expect(racine()).toHaveClass("sombre");
    await waitFor(() => expect(screen.getByText("sombre")).toBeInTheDocument());
    act(() => {
      globalThis.dispatchEvent(new StorageEvent("storage", { key: "theme", newValue: null }));
    });
    expect(racine()).not.toHaveClass("sombre");
  });

  it("se désabonne au démontage", () => {
    const retrait = vi.spyOn(globalThis, "removeEventListener");
    const { unmount } = render(<Temoin />);
    unmount();
    expect(retrait).toHaveBeenCalledWith("storage", expect.any(Function));
  });
});

describe("ScriptTheme", () => {
  it("rend le script inline, inerte côté client (text/plain)", () => {
    const { container } = render(<ScriptTheme />);
    const script = container.querySelector("script");
    expect(script).toHaveAttribute("type", "text/plain");
    expect(script?.innerHTML).toBe(SCRIPT_THEME);
  });

  it("réapplique au montage le choix mémorisé (remontage du mode strict)", () => {
    localStorage.setItem("theme", "sombre");
    render(<ScriptTheme />);
    expect(racine()).toHaveClass("sombre");
  });

  it("après l'hydratation, la classe de <html> remplace le marqueur du script anti-flash", async () => {
    localStorage.setItem("theme", "sombre");
    const style = document.createElement("style");
    style.id = MARQUEUR;
    document.head.append(style);
    render(
      <>
        <ScriptTheme />
        <Temoin />
      </>,
    );
    expect(racine()).toHaveClass("sombre");
    expect(marqueur()).toBeNull();
    await waitFor(() => expect(screen.getByText("sombre")).toBeInTheDocument());
  });

  it("le marqueur seul suffit à lire le thème sombre (avant l'effet)", () => {
    const style = document.createElement("style");
    style.id = MARQUEUR;
    document.head.append(style);
    render(<Temoin />);
    expect(screen.getByText("sombre")).toBeInTheDocument();
  });

  it("reste clair si le stockage est illisible", () => {
    racine().classList.add("sombre");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("bloqué", "SecurityError");
    });
    render(<ScriptTheme />);
    expect(racine()).not.toHaveClass("sombre");
  });
});

describe("SCRIPT_THEME", () => {
  /** Exécute le script comme le navigateur pendant la lecture du HTML. */
  function executer() {
    const script = document.createElement("script");
    script.textContent = SCRIPT_THEME;
    document.body.append(script);
    script.remove();
  }

  it("pose le marqueur dans <head> (une seule fois) et la couleur de barre si le choix mémorisé est sombre, sans toucher à <html>", () => {
    const meta = poserMetaCouleur();
    localStorage.setItem("theme", "sombre");
    const avant = racine().getAttribute("class");
    executer();
    executer();
    expect(document.head.querySelectorAll(`#${MARQUEUR}`)).toHaveLength(1);
    expect(meta.content).toBe("#0f1012");
    // Les attributs de <html> restent ceux du serveur : React n'a aucun écart à signaler à l'hydratation.
    expect(racine().getAttribute("class")).toBe(avant);
  });

  it("reste clair sans choix mémorisé ou avec une valeur inconnue", () => {
    const meta = poserMetaCouleur();
    executer();
    expect(marqueur()).toBeNull();
    localStorage.setItem("theme", "violet");
    executer();
    expect(marqueur()).toBeNull();
    expect(meta.content).toBe("#F5F2EA");
  });

  it("ne lève rien si le stockage est bloqué", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("bloqué", "SecurityError");
    });
    expect(executer).not.toThrow();
    expect(marqueur()).toBeNull();
  });
});
