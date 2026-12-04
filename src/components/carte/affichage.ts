/** Lecture immédiate du thème à la création de la carte : la classe `sombre` posée sur <html> (src/components/ui/theme.tsx). */
export function estSombre(): boolean {
  return document.documentElement.classList.contains("sombre");
}

/** Respecte prefers-reduced-motion (jsdom n'a pas matchMedia). */
export function mouvementReduit(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Grand écran (md de Tailwind, 48rem) : panneau latéral, zoom et plein écran. */
export function grandEcran(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(min-width: 48rem)").matches;
}

/** Longueur CSS simple (« 6rem », « 80px », « 0 ») en pixels ; 0 pour ce qu'on ne sait pas lire. */
export function enPixels(longueur: string, taillePolice = 16): number {
  const m = /^(\d+(?:\.\d+)?)(px|rem|em)?$/.exec(longueur.trim());
  if (!m) return 0;
  const valeur = Number(m[1]);
  return m[2] === "rem" || m[2] === "em" ? valeur * taillePolice : valeur;
}

/** Taille de police racine réelle (16 px si illisible). */
export function taillePoliceRacine(): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}
