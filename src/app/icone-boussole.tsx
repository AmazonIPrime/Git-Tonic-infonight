import { ImageResponse } from "next/og";

/** Couleurs de l'identité installable, alignées sur `globals.css` (texte #171717, fond #ffffff). */
export const COULEURS_PWA = {
  fondIcone: "#171717",
  trait: "#ededed",
  nord: "#e0a458",
  ecranDemarrage: "#ffffff",
} as const;

/** Tailles exigées par le manifeste pour l'installation sur l'écran d'accueil. */
export const TAILLES_ICONE = [192, 512] as const;

/**
 * Pictogramme de boussole sur fond plein.
 * La boussole occupe 60 % du côté, centrée : elle reste dans la zone sûre
 * (cercle de 80 %) d'une icône « maskable », que le téléphone peut rogner en rond.
 */
export function Boussole() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: COULEURS_PWA.fondIcone,
      }}
    >
      <svg width="60%" height="60%" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="45" fill="none" stroke={COULEURS_PWA.trait} strokeWidth="7" />
        <polygon points="50,12 61,50 39,50" fill={COULEURS_PWA.nord} />
        <polygon points="50,88 61,50 39,50" fill={COULEURS_PWA.trait} />
        <circle cx="50" cy="50" r="5" fill={COULEURS_PWA.fondIcone} />
      </svg>
    </div>
  );
}

/** Rend la boussole en PNG carré du côté demandé (en pixels). */
export function imageBoussole(cote: number): ImageResponse {
  return new ImageResponse(<Boussole />, { width: cote, height: cote });
}
