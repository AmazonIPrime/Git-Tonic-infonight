"use client";

import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";
import { classesBouton } from "./bouton";
import { cx } from "./classes";
import { Icone } from "./icones";

export type Theme = "clair" | "sombre";

/** Clé localStorage du choix, et classe posée sur <html> (lue par globals.css, :root.sombre). */
const CLE = "theme";
const CLASSE: Theme = "sombre";
/** Barre d'état du téléphone (meta theme-color), alignée sur --fond de chaque thème. */
const COULEUR_BARRE: Record<Theme, string> = { clair: "#f4f5f7", sombre: "#0f1012" };

/**
 * Script inline, exécuté pendant la lecture du HTML, avant la première peinture : pose la classe si le choix mémorisé est
 * « sombre », clair sinon ; silencieux si le stockage est bloqué (navigation privée, réglages du navigateur).
 */
export const SCRIPT_THEME = `(function(){try{var s=localStorage.getItem(${JSON.stringify(CLE)})===${JSON.stringify(CLASSE)};document.documentElement.classList.toggle(${JSON.stringify(CLASSE)},s);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",s?${JSON.stringify(COULEUR_BARRE.sombre)}:${JSON.stringify(COULEUR_BARRE.clair)})}catch(e){}})()`;

function themeAffiche(): Theme {
  return document.documentElement.classList.contains(CLASSE) ? "sombre" : "clair";
}

function themeServeur(): Theme {
  return "clair";
}

function themeMemorise(): Theme {
  try {
    return localStorage.getItem(CLE) === CLASSE ? "sombre" : "clair";
  } catch {
    // Stockage inaccessible : clair, comme le rendu serveur.
    return "clair";
  }
}

function appliquer(theme: Theme): void {
  document.documentElement.classList.toggle(CLASSE, theme === "sombre");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COULEUR_BARRE[theme]);
}

function memoriser(theme: Theme): void {
  try {
    localStorage.setItem(CLE, theme);
  } catch {
    // Stockage inaccessible : la bascule vaut pour la visite en cours seulement.
  }
}

/** Abonnement : la classe de <html> (source affichée) et le choix fait dans un autre onglet. */
function abonner(rappel: () => void): () => void {
  const observateur = new MutationObserver(rappel);
  observateur.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  const surStockage = (e: StorageEvent) => {
    if (e.key === CLE) appliquer(e.newValue === CLASSE ? "sombre" : "clair");
  };
  window.addEventListener("storage", surStockage);
  return () => {
    observateur.disconnect();
    window.removeEventListener("storage", surStockage);
  };
}

/** Thème affiché (classe de <html>) et bascule mémorisée. Côté serveur et à l'hydratation : « clair ». */
export function useTheme(): { theme: Theme; basculer: () => void } {
  const theme = useSyncExternalStore(abonner, themeAffiche, themeServeur);
  const basculer = useCallback(() => {
    const suivant: Theme = themeAffiche() === "sombre" ? "clair" : "sombre";
    appliquer(suivant);
    memoriser(suivant);
  }, []);
  return { theme, basculer };
}

/**
 * Script anti-flash, rendu par la Barre (présente sur toutes les pages) : layout.tsx n'est pas à nous.
 * Motif du guide Next « Preventing flash » : type text/javascript au serveur, text/plain au client (pas d'avertissement
 * de React, pas de seconde exécution). Le remontage du mode strict (dev) remet <html> à ses attributs JSX : on réapplique
 * le choix mémorisé avant la peinture.
 */
export function ScriptTheme() {
  useLayoutEffect(() => {
    appliquer(themeMemorise());
  }, []);
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: SCRIPT_THEME }}
    />
  );
}

/** Bascule du mode sombre : nom fixe, l'état passe par aria-pressed ; 44 px. */
export function BoutonTheme() {
  const { theme, basculer } = useTheme();
  const sombre = theme === "sombre";
  return (
    <button
      type="button"
      aria-pressed={sombre}
      onClick={basculer}
      className={cx(
        classesBouton(),
        "px-3 aria-pressed:border-accent-700/45 aria-pressed:bg-accent-50 aria-pressed:text-accent-900",
      )}
    >
      <Icone nom={sombre ? "soleil" : "lune"} />
      Mode sombre
    </button>
  );
}
