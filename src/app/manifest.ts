import type { MetadataRoute } from "next";
import { COULEURS_PWA, TAILLES_ICONE } from "./icone-boussole";

/** Manifeste PWA, servi sur `/manifest.webmanifest` : rend l'appli installable sur le téléphone. */
export default function manifest(): MetadataRoute.Manifest {
  const icones = TAILLES_ICONE.map((cote) => ({
    src: `/icon/${cote}`,
    sizes: `${cote}x${cote}`,
    type: "image/png",
  }));
  return {
    id: "/",
    name: "Assistant explorateur",
    short_name: "Explorateur",
    description: "Assistance numérique d'un explorateur seul 121 jours dans le désert du Namib",
    lang: "fr",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: COULEURS_PWA.ecranDemarrage,
    theme_color: COULEURS_PWA.fondIcone,
    icons: [
      ...icones.map((icone) => ({ ...icone, purpose: "any" as const })),
      ...icones.map((icone) => ({ ...icone, purpose: "maskable" as const })),
    ],
  };
}
