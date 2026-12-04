import type { NextConfig } from "next";
import { ENTETES_SECURITE } from "./src/lib/securite/entetes";

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  // N'expose pas la version de Next (en-tête x-powered-by).
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // En-têtes de sécurité sur toutes les réponses (source de vérité : src/lib/securite/entetes).
  async headers() {
    return [{ source: "/:path*", headers: ENTETES_SECURITE }];
  },
};

export default nextConfig;
