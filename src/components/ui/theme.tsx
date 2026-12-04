"use client";

import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";
import { cx } from "./classes";
import { Icone } from "./icones";

export type Theme = "clair" | "sombre";

/** Clé localStorage du choix, et classe posée sur <html> (lue par globals.css, :root.sombre). */
const CLE = "theme";
const CLASSE: Theme = "sombre";
/**
 * Marqueur posé dans <head> par le script anti-flash, AVANT l'hydratation : globals.css lit `:root:has(#theme-precoce)`
 * comme `.sombre`. Le script ne touche pas aux attributs de <html> : React les compare à l'hydratation (className de
 * layout.tsx) et signalerait l'écart ; il ignore en revanche un élément de plus dans <head>. Après l'hydratation, la
 * classe prend le relais et le marqueur est retiré.
 */
export const MARQUEUR = "theme-precoce";
/** Barre d'état du téléphone (meta theme-color), alignée sur --fond de chaque thème. */
const COULEUR_BARRE: Record<Theme, string> = { clair: "#f4f5f7", sombre: "#0f1012" };

/**
 * Script inline, exécuté pendant la lecture du HTML, avant la première peinture : si le choix mémorisé est « sombre »,
 * pose le marqueur dans <head> (une seule fois) et la couleur de barre ; rien sinon (clair, comme le HTML du serveur).
 * Silencieux si le stockage est bloqué (navigation privée, réglages du navigateur).
 */
export const SCRIPT_THEME = `(function(){try{if(localStorage.getItem(${JSON.stringify(CLE)})!==${JSON.stringify(CLASSE)}||document.getElementById(${JSON.stringify(MARQUEUR)}))return;var e=document.createElement("style");e.id=${JSON.stringify(MARQUEUR)};document.head.appendChild(e);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",${JSON.stringify(COULEUR_BARRE.sombre)})}catch(e){}})()`;

function themeAffiche(): Theme {
  const html = document.documentElement;
  return html.classList.contains(CLASSE) || document.getElementById(MARQUEUR) ? "sombre" : "clair";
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
  // La classe suffit désormais : le marqueur du script anti-flash n'a plus de rôle (et garderait le sombre en clair).
  document.getElementById(MARQUEUR)?.remove();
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
 * de React, pas de seconde exécution). Après l'hydratation (effet de mise en page, avant la peinture), la classe du choix
 * mémorisé est posée sur <html> et remplace le marqueur ; le remontage du mode strict (dev) la repose de même.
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

/**
 * Interrupteur du mode sombre (role switch, état par aria-checked) : rangée de 46 px du menu, nom fixe « Mode sombre ».
 * Neutre : piste grise au repos, piste encre une fois allumé (noire en clair, claire en sombre), pastille couleur surface.
 * Icône fixe (lune) : elle nomme le réglage, l'état est porté par l'interrupteur.
 */
export function BoutonTheme({ className }: Readonly<{ className?: string }>) {
  const { theme, basculer } = useTheme();
  const sombre = theme === "sombre";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={sombre}
      onClick={basculer}
      className={cx(
        "group flex min-h-11.5 w-full items-center gap-3 rounded-[0.625rem] bg-transparent px-3 text-left text-base font-medium text-encre normal-nums transition-colors hover:bg-creux focus-visible:outline-offset-[-2px]",
        className,
      )}
    >
      <Icone nom="lune" taille={18} className="text-encre-3" />
      <span className="min-w-0 flex-1">Mode sombre</span>
      <span aria-hidden="true" className="relative h-6 w-10 shrink-0 rounded-full bg-ligne-forte transition-colors duration-200 group-aria-checked:bg-encre">
        <span className="absolute top-0.5 left-0.5 size-5 rounded-full bg-surface shadow-sm transition-[translate] duration-200 ease-(--ease-sortie) group-aria-checked:translate-x-4" />
      </span>
    </button>
  );
}
