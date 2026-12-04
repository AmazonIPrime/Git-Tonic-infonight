import { describe, expect, it } from "vitest";
import { distanceMetres } from "@/lib/domain/trajet";
import {
  ECART_ROUTE_MAX_M,
  echantillonner,
  LIMITE_RESULTATS,
  ecartTropGrand,
  lireItineraireOsrm,
  lirePointParam,
  lireRouteOsrm,
  lireResultatsPhoton,
  longueurMetres,
  MAX_POINTS_VOL_OISEAU,
  volOiseau,
} from "./itineraire";

const lieu = (properties: Record<string, unknown>, coordinates: unknown = [17.0772739, -22.5776104]) => ({
  type: "Feature",
  properties,
  geometry: { type: "Point", coordinates },
});

describe("lireResultatsPhoton", () => {
  it("lit nom, précision et coordonnées (GeoJSON lon,lat inversé en lat,lon)", () => {
    const json = {
      type: "FeatureCollection",
      features: [lieu({ name: "Windhoek", state: "Khomas", country: "Namibie" })],
    };
    expect(lireResultatsPhoton(json)).toEqual([{ nom: "Windhoek", detail: "Khomas, Namibie", lat: -22.5776104, lon: 17.0772739 }]);
  });

  it("nomme une adresse sans nom par « numéro rue » et précise code postal, ville, quartier", () => {
    const json = {
      features: [
        lieu(
          { housenumber: "10", street: "Rue de Rivoli", locality: "Saint-Gervais", city: "Paris", postcode: "75004", state: "Île-de-France", country: "France" },
          [2.3604077, 48.8554814],
        ),
      ],
    };
    expect(lireResultatsPhoton(json)).toEqual([
      { nom: "10 Rue de Rivoli", detail: "75004 Paris, Saint-Gervais, Île-de-France, France", lat: 48.8554814, lon: 2.3604077 },
    ]);
  });

  it("ne répète ni le nom ni une partie déjà dite, et prend le quartier à défaut de localité", () => {
    const json = { features: [lieu({ name: "Allemagne", country: "Allemagne" }), lieu({ name: "Gare", district: "Centre", state: "Centre", country: "Namibie" })] };
    expect(lireResultatsPhoton(json).map((r) => r.detail)).toEqual(["", "Centre, Namibie"]);
    const waregem = { features: [lieu({ name: "Windhoek", postcode: "8790", city: "Waregem", district: "Waregem", country: "Belgique" })] };
    expect(lireResultatsPhoton(waregem)[0].detail).toBe("8790 Waregem, Belgique");
  });

  it("dédoublonne les lieux de même libellé (relation et contour) et garde au plus 6 résultats", () => {
    const doublons = [lieu({ name: "Windhoek", country: "Namibie" }), lieu({ name: "Windhoek", country: "Namibie" })];
    const autres = Array.from({ length: 10 }, (_, i) => lieu({ name: `Lieu ${i}`, country: "Namibie" }));
    const r = lireResultatsPhoton({ features: [...doublons, ...autres] });
    expect(r).toHaveLength(LIMITE_RESULTATS);
    expect(r.filter((x) => x.nom === "Windhoek")).toHaveLength(1);
  });

  it("ignore les entrées invalides sans lever d'erreur", () => {
    const json = {
      features: [
        null,
        "texte",
        { properties: { name: "Sans géométrie" } },
        { geometry: { coordinates: [15, -24] } },
        lieu({ name: "" }),
        lieu({ street: 12 }),
        lieu({ name: "Hors bornes" }, [200, -24]),
        lieu({ name: "Coordonnées texte" }, ["15", "-24"]),
        lieu({ name: "Une seule coordonnée" }, [15]),
        lieu({ name: "Pas un tableau" }, "15,-24"),
        lieu({ name: "Sossusvlei", state: "Hardap", country: "Namibie" }, [15.29, -24.74]),
      ],
    };
    expect(lireResultatsPhoton(json)).toEqual([{ nom: "Sossusvlei", detail: "Hardap, Namibie", lat: -24.74, lon: 15.29 }]);
  });

  it("renvoie une liste vide pour une réponse qui n'est pas une collection", () => {
    expect(lireResultatsPhoton(null)).toEqual([]);
    expect(lireResultatsPhoton([])).toEqual([]);
    expect(lireResultatsPhoton({ features: "x" })).toEqual([]);
  });
});

/** Réponse OSRM au format vu sur routing.openstreetmap.de (routed-foot). */
const osrm = (coordinates: unknown, ecarts: unknown[] = [54.4, 70.5]) => ({
  code: "Ok",
  routes: [{ geometry: { type: "LineString", coordinates }, distance: 736.8, duration: 591.5 }],
  waypoints: ecarts.map((distance) => ({ name: "Rue", location: [14.53, -22.67], distance })),
});

describe("lireRouteOsrm", () => {
  it("lit le tracé, l'écart et le point de raccrochage de chaque point demandé, sans juger", () => {
    const json = osrm([[15, -24], [15.1, -24]], [12, ECART_ROUTE_MAX_M + 1, 3]);
    expect(lireRouteOsrm(json)).toEqual({
      trace: [{ lat: -24, lon: 15 }, { lat: -24, lon: 15.1 }],
      ecarts: [12, ECART_ROUTE_MAX_M + 1, 3],
      ancrages: [{ lat: -22.67, lon: 14.53 }, { lat: -22.67, lon: 14.53 }, { lat: -22.67, lon: 14.53 }],
    });
  });

  it("donne un écart infini et un raccrochage nul aux waypoints illisibles", () => {
    const json = { ...osrm([[15, -24], [15.1, -24]]), waypoints: [null, { distance: "12" }, { distance: Number.NaN, location: [15, 95] }] };
    expect(lireRouteOsrm(json)).toMatchObject({ ecarts: [Infinity, Infinity, Infinity], ancrages: [null, null, null] });
  });

  it("garde ecarts et ancrages à null sans waypoints, et refuse une réponse sans route", () => {
    expect(lireRouteOsrm({ code: "Ok", routes: osrm([[15, -24], [15.1, -24]]).routes })).toMatchObject({ ecarts: null, ancrages: null });
    expect(lireRouteOsrm({ code: "NoRoute", routes: [] })).toBeNull();
    expect(lireRouteOsrm(osrm([[15, -24]]))).toBeNull();
  });
});

describe("ecartTropGrand", () => {
  it("accepte la limite et refuse au-delà ou une distance illisible", () => {
    expect(ecartTropGrand(ECART_ROUTE_MAX_M)).toBe(false);
    expect(ecartTropGrand(ECART_ROUTE_MAX_M + 0.1)).toBe(true);
    expect(ecartTropGrand(Infinity)).toBe(true);
  });
});

describe("lireItineraireOsrm", () => {
  it("lit le tracé GeoJSON en lat,lon", () => {
    const json = osrm([[14.530931, -22.673664], [14.532037, -22.67371], [14.53148, -22.677786]]);
    expect(lireItineraireOsrm(json)).toEqual([
      { lat: -22.673664, lon: 14.530931 },
      { lat: -22.67371, lon: 14.532037 },
      { lat: -22.677786, lon: 14.53148 },
    ]);
  });

  it("refuse le cas du désert : points raccrochés à un sentier à des dizaines de km, route de 0 m", () => {
    const desert = osrm([[15.303102, -24.768733], [15.303102, -24.768733]], [51988.1, 31614.8]);
    expect(lireItineraireOsrm(desert)).toBeNull();
    expect(lireItineraireOsrm(osrm([[15, -24], [15.1, -24]], [10, ECART_ROUTE_MAX_M + 1]))).toBeNull();
  });

  it("accepte un écart à la limite et une réponse sans waypoints", () => {
    expect(lireItineraireOsrm(osrm([[15, -24], [15.1, -24]], [ECART_ROUTE_MAX_M, 0]))).toHaveLength(2);
    expect(lireItineraireOsrm({ code: "Ok", routes: osrm([[15, -24], [15.1, -24]]).routes })).toHaveLength(2);
  });

  it("refuse les waypoints sans distance lisible", () => {
    expect(lireItineraireOsrm(osrm([[15, -24], [15.1, -24]], ["12"]))).toBeNull();
    expect(lireItineraireOsrm({ ...osrm([[15, -24], [15.1, -24]]), waypoints: [null] })).toBeNull();
    expect(lireItineraireOsrm(osrm([[15, -24], [15.1, -24]], [Number.NaN]))).toBeNull();
  });

  it("renvoie null sans route ou avec un tracé invalide", () => {
    expect(lireItineraireOsrm(null)).toBeNull();
    expect(lireItineraireOsrm({ code: "NoRoute", routes: [] })).toBeNull();
    expect(lireItineraireOsrm({ code: "InvalidValue", message: "Invalid coordinate value." })).toBeNull();
    expect(lireItineraireOsrm({ code: "Ok", routes: [] })).toBeNull();
    expect(lireItineraireOsrm({ code: "Ok", routes: [{ geometry: "polyline" }] })).toBeNull();
    expect(lireItineraireOsrm({ code: "Ok", routes: [{ geometry: { coordinates: "x" } }] })).toBeNull();
    expect(lireItineraireOsrm(osrm([[15, -24]]))).toBeNull();
    expect(lireItineraireOsrm(osrm([[15, -24], [15, 95]]))).toBeNull();
  });
});

describe("volOiseau", () => {
  const depart = { lat: -24.74, lon: 15.29 };
  const arrivee = { lat: -24.48, lon: 15.8 };

  it("trace des points réguliers sur le grand cercle, départ et arrivée inclus", () => {
    const points = volOiseau(depart, arrivee, 5000);
    const total = distanceMetres(depart, arrivee);
    expect(points[0]).toEqual(depart);
    expect(points.at(-1)).toEqual(arrivee);
    expect(points).toHaveLength(Math.ceil(total / 5000) + 1);
    expect(longueurMetres(points)).toBeCloseTo(total, 0);
    const pas = distanceMetres(points[0], points[1]);
    expect(distanceMetres(points[3], points[4])).toBeCloseTo(pas, 3);
  });

  it("utilise un pas d'un kilomètre par défaut", () => {
    expect(volOiseau({ lat: 0, lon: 0 }, { lat: 0, lon: 0.1 })).toHaveLength(13);
  });

  it("plafonne le nombre de points sur une très longue distance", () => {
    expect(volOiseau({ lat: 48.85, lon: 2.35 }, { lat: -22.57, lon: 17.08 }, 10)).toHaveLength(MAX_POINTS_VOL_OISEAU);
  });

  it("renvoie départ et arrivée pour deux points confondus", () => {
    expect(volOiseau(depart, depart)).toEqual([depart, depart]);
  });

  it("reste fini pour deux points antipodaux", () => {
    const points = volOiseau({ lat: 0, lon: 0 }, { lat: 0, lon: 180 }, 1_000_000);
    expect(points.every((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))).toBe(true);
    expect(points[1]).toEqual({ lat: 0, lon: 180 / (points.length - 1) });
  });

  it("refuse un pas nul, négatif ou non fini", () => {
    expect(() => volOiseau(depart, arrivee, 0)).toThrow(RangeError);
    expect(() => volOiseau(depart, arrivee, -1)).toThrow(RangeError);
    expect(() => volOiseau(depart, arrivee, Number.NaN)).toThrow(RangeError);
  });
});

describe("echantillonner", () => {
  const liste = Array.from({ length: 11 }, (_, i) => i);

  it("garde le premier et le dernier et répartit le reste", () => {
    expect(echantillonner(liste, 3)).toEqual([0, 5, 10]);
    expect(echantillonner(liste, 6)).toEqual([0, 2, 4, 6, 8, 10]);
  });

  it("renvoie une copie quand la liste tient déjà dans la borne", () => {
    const r = echantillonner(liste, 20);
    expect(r).toEqual(liste);
    expect(r).not.toBe(liste);
  });

  it("arrondit la borne à l'entier inférieur et refuse moins de deux points", () => {
    expect(echantillonner(liste, 3.9)).toEqual([0, 5, 10]);
    expect(() => echantillonner(liste, 1)).toThrow(RangeError);
    expect(() => echantillonner(liste, Number.NaN)).toThrow(RangeError);
  });
});

describe("lirePointParam", () => {
  it("lit « lat,lon » décimal", () => {
    expect(lirePointParam("-22.5776,17.0772")).toEqual({ lat: -22.5776, lon: 17.0772 });
    expect(lirePointParam("0,-180")).toEqual({ lat: 0, lon: -180 });
    // Un relevé GPS ou un clic de carte donne un double complet (jusqu'à 17 chiffres significatifs).
    expect(lirePointParam(`${-22.577610412345678},${17.077273912345678}`)).toEqual({ lat: -22.577610412345678, lon: 17.077273912345678 });
  });

  it.each([null, "", "12,", ",12", "12", "0x10,5", " 5,5", "5, 5", "1e2,5", "5,5,5", "abc,def", "91,0", "0,181", "1.,2"])(
    "refuse %s",
    (valeur) => {
      expect(lirePointParam(valeur)).toBeNull();
    },
  );
});
