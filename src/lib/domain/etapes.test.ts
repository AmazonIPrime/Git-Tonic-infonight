import { describe, expect, it } from "vitest";
import {
  ajouterEtape,
  assemblerTroncons,
  couperAuxEtapes,
  creerEtape,
  deplacerEtape,
  ECART_MIN_ETAPES_M,
  estDoublon,
  idEtape,
  lireEtapes,
  lireEtapesJson,
  longueurVolOiseau,
  MAX_ETAPES,
  MAX_LONGUEUR_NOM_ETAPE,
  meilleurePosition,
  MESSAGES_REFUS,
  nettoyerNomEtape,
  pointsDePassage,
  renommerEtape,
  retirerEtape,
  segments,
  serialiserEtapes,
  serialiserEtapesJson,
  surUneExtremite,
  type Etape,
  type ResultatEtapes,
} from "./etapes";
import { distanceMetres } from "./trajet";

// Données factices de test : une ligne ouest → est dans le Namib, à la même latitude.
const depart = { lat: -24, lon: 15 };
const arrivee = { lat: -24, lon: 16 };
const etape = (lon: number, nom = `Point ${lon}`, lat = -24): Etape => ({ id: idEtape({ lat, lon }), lat, lon, nom });

/** Liste d'un résultat qu'on sait accepté. */
function liste(r: ResultatEtapes): Etape[] {
  if (!r.ok) throw new Error(r.message);
  return r.etapes;
}

/** Ajoute les longitudes dans l'ordre donné, avec insertion au détour minimal. */
function construire(...lons: number[]): Etape[] {
  return lons.reduce<Etape[]>((l, lon) => liste(ajouterEtape(l, { lat: -24, lon, nom: `Point ${lon}` }, depart, arrivee)), []);
}

const noms = (l: readonly Etape[]) => l.map((e) => e.nom);

describe("identifiant et validation", () => {
  it("dérive l'identifiant des coordonnées écrites dans l'URL (stable, sans hasard)", () => {
    expect(idEtape({ lat: -24.123456789, lon: 15.5 })).toBe("-24.123457,15.500000");
    expect(idEtape({ lat: -0.0000001, lon: 0 })).toBe("0.000000,0.000000");
    expect(idEtape({ lat: -24.123456789, lon: 15.5 })).toBe(idEtape({ lat: -24.123456789, lon: 15.5 }));
  });

  it("nettoie le nom et refuse le vide ou le trop long", () => {
    expect(nettoyerNomEtape("  Puits \n de  Gobabeb ")).toBe("Puits de Gobabeb");
    expect(nettoyerNomEtape("x".repeat(MAX_LONGUEUR_NOM_ETAPE))).toHaveLength(MAX_LONGUEUR_NOM_ETAPE);
    expect(nettoyerNomEtape("x".repeat(MAX_LONGUEUR_NOM_ETAPE + 1))).toBeNull();
    expect(nettoyerNomEtape("   ")).toBeNull();
    expect(nettoyerNomEtape(42)).toBeNull();
  });

  it("crée une étape validée ou donne la raison du refus", () => {
    expect(creerEtape({ lat: -24, lon: 15.5, nom: " Puits " })).toEqual({ ok: true, etape: { id: "-24.000000,15.500000", lat: -24, lon: 15.5, nom: "Puits" } });
    expect(creerEtape({ lat: 91, lon: 15, nom: "Puits" })).toEqual({ ok: false, raison: "point" });
    expect(creerEtape(null)).toEqual({ ok: false, raison: "point" });
    // Coordonnées arrondies à 6 décimales dès la création : ce que l'URL et la base relisent.
    expect(creerEtape({ lat: -24.12345678, lon: 15.5, nom: "Puits" })).toMatchObject({ ok: true, etape: { lat: -24.123457 } });
    expect(creerEtape({ lat: -24, lon: 15 })).toEqual({ ok: false, raison: "nom" });
  });

  it("repère un doublon à moins de 10 m, en ignorant au besoin l'étape elle-même", () => {
    const e = etape(15.5);
    const proche = { lat: -24, lon: 15.5 + 0.00005 }; // ≈ 5 m
    expect(distanceMetres(e, proche)).toBeLessThan(ECART_MIN_ETAPES_M);
    expect(estDoublon([e], proche)).toBe(true);
    expect(estDoublon([e], proche, e.id)).toBe(false);
    expect(estDoublon([e], { lat: -24, lon: 15.5002 })).toBe(false); // ≈ 20 m
  });
});

describe("ajouterEtape", () => {
  it("insère chaque étape là où elle allonge le moins le trajet", () => {
    expect(noms(construire(15.5))).toEqual(["Point 15.5"]);
    expect(noms(construire(15.5, 15.2, 15.8, 15.6))).toEqual(["Point 15.2", "Point 15.5", "Point 15.6", "Point 15.8"]);
  });

  it("à égalité de détour, prend la première position", () => {
    // Même point de part et d'autre : le détour est identique avant ou après l'étape existante (doublon exclu par la latitude).
    const existante = etape(15.5, "Nord", -23.9);
    const symetrique = { lat: -24.1, lon: 15.5 };
    const position = meilleurePosition([existante], symetrique, { lat: -24, lon: 15.5 }, { lat: -24, lon: 15.5 });
    expect(position).toBe(0);
  });

  it("ajoute à la fin quand le départ ou l'arrivée est inconnu (GPS en attente)", () => {
    const l = [etape(15.8)];
    expect(meilleurePosition(l, etape(15.2), null, arrivee)).toBe(1);
    expect(meilleurePosition(l, etape(15.2), depart, null)).toBe(1);
    expect(noms(liste(ajouterEtape(l, { lat: -24, lon: 15.2, nom: "Ouest" }, null, null)))).toEqual(["Point 15.8", "Ouest"]);
  });

  it("ne modifie jamais la liste reçue", () => {
    const l = construire(15.5);
    const copie = [...l];
    ajouterEtape(l, { lat: -24, lon: 15.2, nom: "Ouest" }, depart, arrivee);
    expect(l).toEqual(copie);
  });

  it.each([
    ["point", { lat: Number.NaN, lon: 15, nom: "Puits" }],
    ["nom", { lat: -24, lon: 15.3, nom: "" }],
    ["doublon", { lat: -24, lon: 15.50005, nom: "Encore" }],
  ] as const)("refuse (%s) avec un message clair", (raison, nouvelle) => {
    const r = ajouterEtape(construire(15.5), nouvelle, depart, arrivee);
    expect(r).toEqual({ ok: false, raison, message: MESSAGES_REFUS[raison] });
  });

  it(`refuse au-delà de ${MAX_ETAPES} étapes`, () => {
    const pleine = construire(...Array.from({ length: MAX_ETAPES }, (_, i) => 15.1 + i * 0.1));
    expect(pleine).toHaveLength(MAX_ETAPES);
    const r = ajouterEtape(pleine, { lat: -24, lon: 15.95, nom: "De trop" }, depart, arrivee);
    expect(r).toEqual({ ok: false, raison: "maximum", message: "8 étapes au maximum." });
  });
});

describe("réordonner, retirer, renommer", () => {
  const l = construire(15.2, 15.5, 15.8);

  it("déplace une étape d'un index à l'autre", () => {
    expect(noms(deplacerEtape(l, 0, 2))).toEqual(["Point 15.5", "Point 15.8", "Point 15.2"]);
    expect(noms(deplacerEtape(l, 2, 1))).toEqual(["Point 15.2", "Point 15.8", "Point 15.5"]);
    expect(deplacerEtape(l, 0, 2)[2].id).toBe(l[0].id);
  });

  it.each([
    [-1, 0],
    [0, 3],
    [1, 1],
    [0.5, 1],
  ])("laisse la liste telle quelle hors bornes (%s → %s)", (de, vers) => {
    const r = deplacerEtape(l, de, vers);
    expect(r).toEqual(l);
    expect(r).not.toBe(l);
  });

  it("retire une étape par identifiant", () => {
    expect(noms(retirerEtape(l, l[1].id))).toEqual(["Point 15.2", "Point 15.8"]);
    expect(retirerEtape(l, "inconnu")).toEqual(l);
  });

  it("renomme en gardant l'identifiant et la place", () => {
    const r = liste(renommerEtape(l, l[1].id, "  Puits  "));
    expect(r[1]).toEqual({ ...l[1], nom: "Puits" });
    expect(r[0]).toBe(l[0]);
  });

  it("refuse un nom invalide ou une étape inconnue", () => {
    expect(renommerEtape(l, l[1].id, " ")).toMatchObject({ ok: false, raison: "nom" });
    expect(renommerEtape(l, "inconnu", "Puits")).toMatchObject({ ok: false, raison: "introuvable" });
  });
});

describe("tronçons", () => {
  const l = construire(15.5);

  it("donne les points de passage dans l'ordre, sans champ en trop", () => {
    expect(pointsDePassage(depart, l, arrivee)).toEqual([depart, { lat: -24, lon: 15.5 }, arrivee]);
  });

  it("découpe départ → étapes → arrivée avec la distance de chaque tronçon", () => {
    const s = segments(depart, l, arrivee);
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ de: depart, a: { lat: -24, lon: 15.5 } });
    expect(s[1]).toMatchObject({ de: { lat: -24, lon: 15.5 }, a: arrivee });
    expect(s[0].distanceVolOiseauM).toBeCloseTo(distanceMetres(depart, l[0]), 6);
    expect(segments(depart, [], arrivee)).toHaveLength(1);
  });

  it("mesure la longueur à vol d'oiseau en passant par les étapes", () => {
    const detour = [etape(15.5, "Sud", -24.5)];
    expect(longueurVolOiseau(depart, [], arrivee)).toBeCloseTo(distanceMetres(depart, arrivee), 6);
    expect(longueurVolOiseau(depart, detour, arrivee)).toBeGreaterThan(distanceMetres(depart, arrivee) + 10_000);
  });
});

describe("couperAuxEtapes et assemblerTroncons", () => {
  const trace = [0, 0.1, 0.2, 0.3, 0.4, 0.5].map((d) => ({ lat: -24, lon: 15 + d }));

  it("coupe le tracé au point le plus proche de chaque étape, point de coupe partagé", () => {
    const troncons = couperAuxEtapes(trace, [{ lat: -24.001, lon: 15.21 }, { lat: -24, lon: 15.39 }]);
    expect(troncons.map((t) => t.map((p) => Math.round((p.lon - 15) * 10)))).toEqual([[0, 1, 2], [2, 3, 4], [4, 5]]);
  });

  it("ne revient jamais en arrière sur le tracé, même avec des étapes données à rebours", () => {
    // Étape 1 à l'est de l'étape 2 : toute coupe commune entre les deux coûte pareil, on garde la première.
    const troncons = couperAuxEtapes(trace, [{ lat: -24, lon: 15.4 }, { lat: -24, lon: 15.1 }]);
    expect(troncons.map((t) => t.length)).toEqual([2, 1, 5]);
    // Monotone : chaque coupe est comptée deux fois, le tracé entier une fois.
    expect(troncons.flat()).toHaveLength(trace.length + 2);
    expect(assemblerTroncons(troncons)).toEqual(trace);
  });

  it("donne autant de tronçons vides que de coupes sur un tracé vide", () => {
    expect(couperAuxEtapes([], [{ lat: -24, lon: 15.1 }])).toEqual([[], []]);
  });

  it("sans étape, un seul tronçon ; tracé vide, un tronçon vide", () => {
    expect(couperAuxEtapes(trace, [])).toEqual([trace]);
    expect(couperAuxEtapes([], [])).toEqual([[]]);
  });

  it("recolle les tronçons sans doubler la jonction", () => {
    const troncons = couperAuxEtapes(trace, [{ lat: -24, lon: 15.2 }]);
    expect(assemblerTroncons(troncons)).toEqual(trace);
    expect(assemblerTroncons([[trace[0]], [trace[2], trace[3]], []])).toEqual([trace[0], trace[2], trace[3]]);
    expect(assemblerTroncons([[], [trace[1]]])).toEqual([trace[1]]);
  });
});

describe("paramètre d'URL", () => {
  const l = [etape(15.2, "Puits, nord | ouest"), etape(15.5, "Dune 45 %")];

  it("sérialise « lat,lon,nom|… » avec le nom encodé", () => {
    expect(serialiserEtapes(l)).toBe("-24.000000,15.200000,Puits%2C%20nord%20%7C%20ouest|-24.000000,15.500000,Dune%2045%20%25");
    expect(serialiserEtapes([])).toBe("");
  });

  it("relit ce qu'il a écrit, identifiants compris", () => {
    expect(lireEtapes(serialiserEtapes(l))).toEqual(l);
    // Passage par URLSearchParams, comme dans la vraie requête.
    const params = new URLSearchParams({ etapes: serialiserEtapes(l) });
    expect(lireEtapes(new URLSearchParams(params.toString()).get("etapes"))).toEqual(l);
  });

  it("n'a aucune étape sans paramètre", () => {
    expect(lireEtapes(null)).toEqual([]);
    expect(lireEtapes("")).toEqual([]);
  });

  it.each([
    ["coordonnées sans nom", "-24,15.2"],
    ["nom vide", "-24,15.2,"],
    ["latitude hors bornes", "-95,15.2,Puits"],
    ["nombre en notation exponentielle", "-2.4e1,15.2,Puits"],
    ["encodage cassé", "-24,15.2,Puits%E0%A4%A"],
    ["entrée vide", "-24,15.2,Puits|"],
    ["doublon", "-24,15.2,Puits|-24,15.20001,Encore"],
    ["une entrée de trop", Array.from({ length: MAX_ETAPES + 1 }, (_, i) => `-24,${15 + i / 10},P${i}`).join("|")],
  ])("refuse tout le paramètre si une entrée est invalide (%s)", (_cas, valeur) => {
    expect(lireEtapes(valeur)).toBeNull();
  });

  it(`accepte exactement ${MAX_ETAPES} étapes`, () => {
    const valeur = Array.from({ length: MAX_ETAPES }, (_, i) => `-24,${15 + i / 10},P${i}`).join("|");
    expect(lireEtapes(valeur)).toHaveLength(MAX_ETAPES);
  });
});

describe("stockage JSON", () => {
  const l = [etape(15.2, "Puits"), etape(15.5, "Dune")];

  it("stocke { lat, lon, nom } sans identifiant et le relit à l'identique", () => {
    const texte = serialiserEtapesJson(l);
    expect(JSON.parse(texte)).toEqual([{ lat: -24, lon: 15.2, nom: "Puits" }, { lat: -24, lon: 15.5, nom: "Dune" }]);
    expect(lireEtapesJson(texte)).toEqual(l);
  });

  it.each([null, undefined, 12, "", "pas du json", "{}", '"texte"'])("ne lit aucune étape dans %j", (valeur) => {
    expect(lireEtapesJson(valeur)).toEqual([]);
  });

  it("écarte les entrées invalides et les doublons, garde l'ordre", () => {
    const texte = JSON.stringify([null, { lat: -24, lon: 15.2, nom: "Puits" }, { lat: 200, lon: 0, nom: "Faux" }, { lat: -24, lon: 15.2, nom: "Bis" }, { lat: -24, lon: 15.5, nom: "  " }, { lat: -24, lon: 15.8, nom: "Dune" }]);
    expect(noms(lireEtapesJson(texte))).toEqual(["Puits", "Dune"]);
  });

  it(`garde au plus ${MAX_ETAPES} étapes`, () => {
    const texte = JSON.stringify(Array.from({ length: MAX_ETAPES + 3 }, (_, i) => ({ lat: -24, lon: 15 + i / 10, nom: `P${i}` })));
    expect(lireEtapesJson(texte)).toHaveLength(MAX_ETAPES);
  });
});

describe("relecture (défauts trouvés en revue)", () => {
  it.each([
    ["arrondi qui bascule à la 5e décimale", -23.5600049, 15.0000049999],
    ["zéro négatif", -0.0000001, 15.2],
  ])("garde le même identifiant après un aller-retour par l'URL ou la base (%s)", (_cas, lat, lon) => {
    const r = ajouterEtape([], { lat, lon, nom: "Puits" }, null, null);
    const [e] = liste(r);
    const params = new URLSearchParams({ etapes: serialiserEtapes([e]) });
    expect(lireEtapes(new URLSearchParams(params.toString()).get("etapes"))?.[0]).toEqual(e);
    expect(lireEtapesJson(serialiserEtapesJson([e]))[0]).toEqual(e);
  });

  it("coupe un aller-retour sur l'aller quand le retour passe plus près de la première étape", () => {
    // Aller vers l'est sur -24, demi-tour à 15.4, retour 20 m plus au nord.
    const aller = [0, 0.1, 0.2, 0.3, 0.4].map((d) => ({ lat: -24, lon: 15 + d }));
    const retour = [0.3, 0.2, 0.1, 0].map((d) => ({ lat: -23.99982, lon: 15 + d }));
    const trace = [...aller, ...retour];
    const e1 = { lat: -23.99987, lon: 15.1 }; // ≈ 14 m de l'aller, ≈ 6 m du retour
    const e2 = { lat: -24, lon: 15.4 }; // le demi-tour
    expect(distanceMetres(e1, retour[2])).toBeLessThan(distanceMetres(e1, aller[1]));
    const troncons = couperAuxEtapes(trace, [e1, e2]);
    expect(troncons.map((t) => t.length)).toEqual([2, 4, 5]);
    expect(troncons[0].at(-1)).toEqual(aller[1]);
    expect(troncons[1].at(-1)).toEqual(aller[4]);
  });

  it("refuse une étape posée sur le départ ou l'arrivée (tronçon nul)", () => {
    const surDepart = ajouterEtape([], { lat: -24, lon: 15.00005, nom: "Ici" }, depart, arrivee);
    expect(surDepart).toEqual({ ok: false, raison: "extremite", message: MESSAGES_REFUS.extremite });
    expect(ajouterEtape([], { lat: -24, lon: 16, nom: "Là" }, depart, arrivee)).toMatchObject({ ok: false, raison: "extremite" });
    // Départ ou arrivée inconnus : rien à comparer.
    expect(ajouterEtape([], { lat: -24, lon: 16, nom: "Là" }, null, null).ok).toBe(true);
    // Exporté pour la route : une étape lue dans l'URL peut aussi tomber sur une extrémité.
    expect(surUneExtremite({ lat: -24, lon: 16.00005 }, null, arrivee)).toBe(true);
    expect(surUneExtremite({ lat: -24, lon: 15.5 }, depart, arrivee)).toBe(false);
  });
});
