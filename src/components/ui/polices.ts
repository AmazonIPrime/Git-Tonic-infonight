import { GeistSans } from "geist/font/sans";
import localFont from "next/font/local";

/** Geist Sans (paquet geist, OFL) : interface, corps, chiffres. Variable CSS --font-geist-sans. */
export const geist = GeistSans;

/** Fraunces (paquet @fontsource-variable/fraunces, OFL), axes opsz et wght : grands titres h1 seulement. */
export const fraunces = localFont({
  src: "../../../node_modules/@fontsource-variable/fraunces/files/fraunces-latin-opsz-normal.woff2",
  variable: "--font-fraunces",
  weight: "100 900",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
  adjustFontFallback: "Times New Roman",
});
