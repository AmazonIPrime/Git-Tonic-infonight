import { connection, type NextRequest } from "next/server";
import { rechercherAdresse } from "@/lib/data/geo";
import { lirePointParam } from "@/lib/domain/itineraire";

/**
 * Recherche d'adresse : GET /api/geo/recherche?q=...&lat=..&lon=..
 * lat/lon (facultatifs) classent les résultats près de l'explorateur ; invalides, ils sont ignorés.
 */
export async function GET(request: NextRequest) {
  await connection();
  const p = request.nextUrl.searchParams;
  const pres = lirePointParam(`${p.get("lat") ?? ""},${p.get("lon") ?? ""}`);
  try {
    const resultats = await rechercherAdresse(p.get("q") ?? "", pres);
    return Response.json({ resultats }, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (erreur) {
    console.error("Recherche d'adresse en échec", erreur);
    return Response.json({ erreur: "Recherche d'adresse indisponible pour le moment." }, { status: 502 });
  }
}
