import { imageBoussole } from "./icone-boussole";

/** Icône d'écran d'accueil iOS (apple-touch-icon), 180 × 180 recommandé par Apple. */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return imageBoussole(size.width);
}
