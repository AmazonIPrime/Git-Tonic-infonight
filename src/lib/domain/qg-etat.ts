/**
 * Chantier C5 : état consolidé de l'explorateur vu du QG « Star Command ». Fonction pure : tout ce qui vient de la base
 * (lu par src/lib/data/qg-etat.ts) entre par EntreesEtat, l'heure par `maintenant`. Les règles de evaluerEtat (qg.ts)
 * sont reprises telles quelles et complétées : SOS, chute, chaleur, ralentissement, téléphone muet, batterie, robots, pause.
 */
import {
  constatActivite,
  constatRelance,
  constatVigilance,
  dateMarquee,
  dernierSigneDeVie,
  LIBELLES_NIVEAU,
  minutesEcoulees,
  plusRecent,
  relanceSansReponseEnCours,
  statutDe,
  type Constat,
  type SigneDeVie,
  type Statut,
  type TestEnregistre,
} from "./qg";
import type {
  Acquittement,
  BatterieEntrante,
  ChaleurQg,
  ConstatQg,
  EntreeJournal,
  EtatConsolide,
  MesureVigilance,
  PointTrace,
  PositionQg,
  TendanceVigilance,
  TypeEvenement,
} from "./qg-contrat";
import type { AlerteRobot } from "./sante-robots";

/** Ralentissement signalé à partir de +20 % par rapport à sa propre moyenne. */
export const SEUIL_RALENTISSEMENT = 0.2;
/** Il faut au moins 3 tests précédents pour parler de « sa moyenne ». */
export const TESTS_MIN_MOYENNE = 3;
/** Téléphone muet : 5 battements manqués à 3 min. */
export const SILENCE_TELEPHONE_MIN = 15;
/** Fenêtre de la trace montrée sur la carte du QG. */
export const HEURES_TRACE = 6;
/** Durée maximale d'une pause (aussi bornée à l'envoi, voir qg-validation.ts). */
export const PAUSE_MAX_HEURES = 12;
/** Bornes de ce que renvoie l'état. */
export const SERIE_VIGILANCE_MAX = 20;
export const TRACE_MAX_POINTS = 500;
export const JOURNAL_MAX = 50;
/** Batterie faible (fraction) : à surveiller hors charge. */
export const BATTERIE_FAIBLE = 0.2;

/** Battement du téléphone relu en base. */
export type BattementLu = { id: number; mesureLe: string; position: PositionQg | null; batterie: BatterieEntrante | null };
/** Événement de l'explorateur relu en base ; `clos` pour un SOS ou une chute clos. */
export type EvenementLu = {
  id: number;
  type: TypeEvenement;
  date: string;
  position: PositionQg | null;
  jusqua: string | null;
  cible: string | null;
  clos: { le: string; par: string } | null;
};
export type SigneRecent = { id: number; type: "checkin" | "mouvement"; date: string; intensite: number | null };
export type TestLuEtat = TestEnregistre & { id?: number };

export type EntreesEtat = {
  /** 20 derniers tests de vigilance. */
  tests: readonly TestLuEtat[];
  /** Dernier signe de chaque type (derniersSignesParType). */
  derniersSignes: readonly SigneDeVie[];
  signesRecents: readonly SigneRecent[];
  relances: readonly { id: number; date: string }[];
  /** 6 dernières heures + le dernier. */
  battements: readonly BattementLu[];
  /** 50 derniers + SOS et chutes encore ouverts + dernière pause et dernière reprise. */
  evenements: readonly EvenementLu[];
  acquittements: readonly ({ cle: string } & Acquittement)[];
  chaleur: ChaleurQg | null;
  robots: readonly AlerteRobot[];
  trajet: EtatConsolide["trajet"];
  contacts: EtatConsolide["contacts"];
};

const MESSAGE_AUCUNE_DONNEE =
  "Aucune donnée reçue du téléphone de l'explorateur : active la télé-assistance sur son téléphone (page Ce téléphone).";

/** Heure d'un message rendu par le serveur, qui ne connaît pas le fuseau de l'opérateur : date marquée, que l'écran remplace par l'heure locale. */
const heure = dateMarquee;

function decrirePosition(p: PositionQg | null): string {
  if (p === null) return "position inconnue";
  const precision = p.precisionM === null ? "" : ` (± ${Math.round(p.precisionM)} m)`;
  return `position ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}${precision}`;
}

function chrono<T>(liste: readonly T[], date: (e: T) => string): T[] {
  return liste.toSorted((a, b) => Date.parse(date(a)) - Date.parse(date(b)));
}

/* ------------------------------------------------------------------ Vigilance */

/** Le dernier test comparé à la moyenne des précédents de l'explorateur lui-même (série chronologique, 20 au plus). */
export function tendanceVigilance(tests: readonly TestEnregistre[]): TendanceVigilance {
  const serie: MesureVigilance[] = chrono(tests, (t) => t.date)
    .slice(-SERIE_VIGILANCE_MAX)
    .map((t) => ({ date: t.date, tempsMedianMs: t.tempsMedianMs, niveau: t.niveau }));
  const dernier = serie.at(-1) ?? null;
  const precedents = serie.slice(0, -1);
  if (dernier === null || precedents.length < TESTS_MIN_MOYENNE) {
    return { serie, dernier, moyenneMs: null, ecartPourcent: null, ralentissement: false };
  }
  const moyenne = precedents.reduce((total, t) => total + t.tempsMedianMs, 0) / precedents.length;
  const ecart = (dernier.tempsMedianMs - moyenne) / moyenne;
  return {
    serie,
    dernier,
    moyenneMs: Math.round(moyenne),
    ecartPourcent: Math.round(ecart * 100),
    ralentissement: ecart >= SEUIL_RALENTISSEMENT,
  };
}

/* ------------------------------------------------------------------ Pause */

type Pause = { depuis: string; jusqua: string };

/**
 * Dernière pause demandée et sa fin réelle : `jusqua` (borné à 12 h), ou la reprise qui l'a suivie.
 * En cours si elle a commencé et que sa fin n'est pas passée.
 */
function dernierePause(evenements: readonly EvenementLu[], maintenant: Date): { pause: Pause; enCours: boolean } | null {
  const pause = plusRecent(evenements.filter((e) => e.type === "pause" && e.jusqua !== null));
  if (pause === null) return null;
  const debut = Date.parse(pause.date);
  const borne = Math.min(Date.parse(pause.jusqua as string), debut + PAUSE_MAX_HEURES * 3_600_000);
  const reprise = plusRecent(evenements.filter((e) => e.type === "reprise" && Date.parse(e.date) >= debut));
  const fin = reprise === null ? borne : Math.min(borne, Date.parse(reprise.date));
  const t = maintenant.getTime();
  return { pause: { depuis: pause.date, jusqua: new Date(fin).toISOString() }, enCours: debut <= t && t < fin };
}

/**
 * Inactivité : règle existante (30 min sans signe de vie), neutralisée pendant une pause. Une pause finie compte
 * comme point de départ : l'alerte vient 30 min après sa fin si rien n'a suivi, pas dès la seconde où elle se termine.
 */
function constatInactivite(dernier: SigneDeVie | null, pause: ReturnType<typeof dernierePause>, maintenant: Date): Constat | null {
  if (pause?.enCours) return null;
  if (dernier === null || pause === null || Date.parse(pause.pause.jusqua) <= Date.parse(dernier.date)) return constatActivite(dernier, maintenant);
  const finPause = pause.pause.jusqua;
  const constat = constatActivite({ type: dernier.type, date: finPause }, maintenant);
  if (constat === null) return null;
  return { ...constat, cle: `inactivite:pause:${pause.pause.depuis}`, message: `Aucun signe de vie depuis la fin de la pause (${heure(finPause)}).` };
}

/* ------------------------------------------------------------------ Constats */

function sosOuverts(evenements: readonly EvenementLu[]): EvenementLu[] {
  return chrono(
    evenements.filter((e) => e.type === "sos" && e.clos === null),
    (e) => e.date,
  );
}

/** Clé du constat qui regroupe les SOS ouverts : celle du dernier, pour qu'un nouveau SOS après une prise en charge sonne de nouveau. */
function cleSosOuverts(evenements: readonly EvenementLu[]): string | null {
  const dernier = sosOuverts(evenements).at(-1);
  return dernier === undefined ? null : `sos:${dernier.id}`;
}

/** Les SOS ouverts font UN constat (un SOS répété sous la panique n'empile pas de blocs), la position est celle du dernier. */
function constatSos(evenements: readonly EvenementLu[]): Constat | null {
  const ouverts = sosOuverts(evenements);
  const dernier = ouverts.at(-1);
  const cle = cleSosOuverts(evenements);
  if (dernier === undefined || cle === null) return null;
  const quand =
    ouverts.length === 1 ? `déclenché à ${heure(dernier.date)}` : `${ouverts.length} fois depuis ${heure(ouverts[0].date)}, dernier à ${heure(dernier.date)}`;
  return { cle, gravite: "alerte", message: `SOS ${quand}, ${decrirePosition(dernier.position)}.` };
}

function constatsChutes(evenements: readonly EvenementLu[]): Constat[] {
  const ouvertes = chrono(
    evenements.filter((e) => e.type === "chute" && e.clos === null),
    (e) => e.date,
  );
  return ouvertes.map((e) => ({ cle: `chute:${e.id}`, gravite: "alerte", message: `Chute détectée à ${heure(e.date)}, pas de réponse à « Tu es tombé ? ».` }));
}

function constatChaleur(chaleur: ChaleurQg | null): Constat | null {
  if (chaleur?.niveau !== "critique" && chaleur?.niveau !== "élevé") return null;
  return {
    cle: `chaleur:${chaleur.calculeLe.slice(0, 10)}`,
    gravite: chaleur.niveau === "critique" ? "alerte" : "surveiller",
    message: `${chaleur.titre}.`,
  };
}

function constatRalentissement(tendance: TendanceVigilance): Constat | null {
  if (!tendance.ralentissement || tendance.dernier === null) return null;
  return {
    cle: `ralentissement:${tendance.dernier.date}`,
    gravite: "surveiller",
    message: `Réactions ${tendance.ecartPourcent} % plus lentes que sa moyenne (${tendance.dernier.tempsMedianMs} ms contre ${tendance.moyenneMs} ms).`,
  };
}

function constatSilence(dernier: BattementLu | null, enPause: boolean, maintenant: Date): Constat | null {
  if (dernier === null || enPause) return null;
  const minutes = minutesEcoulees(dernier.mesureLe, maintenant);
  if (minutes < SILENCE_TELEPHONE_MIN) return null;
  return {
    cle: `silence:${dernier.mesureLe}`,
    gravite: "surveiller",
    message: `Téléphone de l'explorateur muet depuis ${minutes} min (dernier envoi à ${heure(dernier.mesureLe)}).`,
  };
}

function constatBatterie(avecBatterie: BattementLu | null): Constat | null {
  const batterie = avecBatterie?.batterie;
  if (!avecBatterie || !batterie || batterie.niveau > BATTERIE_FAIBLE || batterie.enCharge === true) return null;
  const charge = batterie.enCharge === false ? ", hors charge" : "";
  return {
    cle: `batterie:${avecBatterie.mesureLe}`,
    gravite: "surveiller",
    message: `Batterie du téléphone à ${Math.round(batterie.niveau * 100)} %${charge}.`,
  };
}

function constatsRobots(robots: readonly AlerteRobot[]): Constat[] {
  return robots
    .filter((r) => r.rouge)
    .map((r) => ({ cle: `robot:${r.id}`, gravite: "surveiller", message: `Robot ${r.robot} : ${r.titre}.` }));
}

function constatPause(pause: ReturnType<typeof dernierePause>): Constat | null {
  if (!pause?.enCours) return null;
  return {
    cle: `pause:${pause.pause.depuis}`,
    gravite: "surveiller",
    message: `Télé-assistance en pause jusqu'à ${heure(pause.pause.jusqua)}, demandée par l'explorateur.`,
  };
}

function aucuneDonnee(e: EntreesEtat): boolean {
  return [e.tests, e.derniersSignes, e.signesRecents, e.relances, e.battements, e.evenements].every((l) => l.length === 0);
}

/* ------------------------------------------------------------------ Journal */

type Brouillon = Omit<EntreeJournal, "acquittement" | "clos" | "idEvenement" | "position" | "detail"> &
  Partial<Pick<EntreeJournal, "clos" | "idEvenement" | "position" | "detail">> & { cleConstat?: string };

const GRAVITE_TEST: Record<TestEnregistre["niveau"], Statut> = { bonne: "ok", moyenne: "surveiller", degradee: "alerte" };

const LIBELLES_CLES: Record<string, string> = {
  sos: "SOS",
  chute: "chute",
  relance: "relance sans réponse",
  inactivite: "inactivité",
  vigilance: "vigilance",
  chaleur: "chaleur",
};

function journalSignes(e: EntreesEtat): Brouillon[] {
  const signes: Brouillon[] = e.signesRecents.map((s) =>
    s.type === "checkin"
      ? { id: `checkin:${s.id}`, type: "checkin", date: s.date, titre: "Check-in « Je vais bien »", gravite: "ok" }
      : { id: `mouvement:${s.id}`, type: "mouvement", date: s.date, titre: "Mouvement détecté", detail: `intensité ${s.intensite} m/s²`, gravite: "info" },
  );
  const tests: Brouillon[] = e.tests.map((t) => ({
    id: `test:${t.id ?? t.date}`,
    type: "test",
    date: t.date,
    titre: `Test de vigilance : ${LIBELLES_NIVEAU[t.niveau]}`,
    detail: `médiane ${t.tempsMedianMs} ms, faux départs : ${t.fauxDeparts}`,
    gravite: GRAVITE_TEST[t.niveau],
  }));
  const relances: Brouillon[] = e.relances.map((r) => ({
    id: `relance_sans_reponse:${r.id}`,
    type: "relance_sans_reponse",
    date: r.date,
    titre: "Pas de réponse à « Tout va bien ? »",
    gravite: "alerte",
    cleConstat: `relance:${r.date}`,
  }));
  return [...signes, ...tests, ...relances];
}

/** Fin d'une pause enregistrée, bornée à PAUSE_MAX_HEURES après sa date : celle que le QG applique vraiment. */
function finPauseBornee(ev: EvenementLu): string {
  const borne = Date.parse(ev.date) + PAUSE_MAX_HEURES * 3_600_000;
  return new Date(Math.min(Date.parse(ev.jusqua ?? ev.date), borne)).toISOString();
}

function brouillonEvenement(ev: EvenementLu, cleSos: string | null): Brouillon | null {
  const commun = { id: `${ev.type}:${ev.id}`, date: ev.date, position: ev.position && { lat: ev.position.lat, lon: ev.position.lon } };
  const urgence = { clos: ev.clos, idEvenement: ev.clos === null ? ev.id : null, gravite: "alerte" as const, cleConstat: ev.type === "sos" && ev.clos === null ? (cleSos ?? `sos:${ev.id}`) : `${ev.type}:${ev.id}` };
  switch (ev.type) {
    case "sos":
      return { ...commun, ...urgence, type: "sos", titre: "SOS de l'explorateur", detail: decrirePosition(ev.position) };
    case "chute":
      return { ...commun, ...urgence, type: "chute", titre: "Chute détectée, sans réponse" };
    case "sos_annule":
      return { ...commun, type: "sos_annule", titre: "SOS annulé par l'explorateur (fausse alerte)", gravite: "info" };
    case "chute_annulee":
      return { ...commun, type: "chute_annulee", titre: "Chute détectée, l'explorateur a répondu « Je vais bien »", gravite: "info" };
    case "pause":
      return { ...commun, type: "pause", titre: `Pause demandée jusqu'à ${heure(finPauseBornee(ev))}`, gravite: "info" };
    case "reprise":
      return { ...commun, type: "reprise", titre: "Télé-assistance reprise", gravite: "info" };
    default:
      // checkin et relance_sans_reponse : déjà dans le journal par signes_vie et relances_qg.
      return null;
  }
}

function journal(e: EntreesEtat, acquittements: ReadonlyMap<string, Acquittement>): EntreeJournal[] {
  const cleSos = cleSosOuverts(e.evenements);
  const brouillons: Brouillon[] = [
    ...journalSignes(e),
    ...e.evenements.map((ev) => brouillonEvenement(ev, cleSos)).filter((b) => b !== null),
    ...e.acquittements.map((a): Brouillon => {
      const prefixe = a.cle.split(":")[0];
      return {
        id: `acquittement:${a.cle}`,
        type: "acquittement",
        date: a.le,
        titre: `Pris en charge par ${a.par}`,
        detail: `Alerte ${LIBELLES_CLES[prefixe] ?? prefixe}`,
        gravite: "info",
      };
    }),
  ];
  const parId = new Map(brouillons.map((b) => [b.id, b]));
  return [...parId.values()]
    .toSorted((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, JOURNAL_MAX)
    .map(({ cleConstat, ...b }) => ({
      ...b,
      detail: b.detail ?? null,
      position: b.position ?? null,
      clos: b.clos ?? null,
      idEvenement: b.idEvenement ?? null,
      acquittement: cleConstat === undefined ? null : (acquittements.get(cleConstat) ?? null),
    }));
}

/* ------------------------------------------------------------------ Téléphone, position, trace */

/** Position réelle la plus récente, d'un battement ou d'un événement (SOS, chute...). */
export function positionLaPlusRecente(battements: readonly BattementLu[], evenements: readonly EvenementLu[]): PositionQg | null {
  const positions = [...battements.map((b) => b.position), ...evenements.map((ev) => ev.position)].filter((p) => p !== null);
  return chrono(positions, (p) => p.mesureeLe).at(-1) ?? null;
}

function trace(battements: readonly BattementLu[], maintenant: Date): PointTrace[] {
  const depuis = maintenant.getTime() - HEURES_TRACE * 3_600_000;
  const points = new Map<string, PointTrace>();
  for (const b of battements) {
    if (b.position && Date.parse(b.position.mesureeLe) >= depuis) {
      points.set(b.position.mesureeLe, { lat: b.position.lat, lon: b.position.lon, mesureeLe: b.position.mesureeLe });
    }
  }
  return chrono([...points.values()], (p) => p.mesureeLe).slice(-TRACE_MAX_POINTS);
}

/* ------------------------------------------------------------------ Assemblage */

const ORDRE_GRAVITE: Record<Constat["gravite"], number> = { alerte: 0, surveiller: 1 };

/** État complet du QG à l'instant `maintenant` : statut, raison, constats triés, téléphone, carte, journal. */
export function consoliderEtat(e: EntreesEtat, maintenant: Date): EtatConsolide {
  const pause = dernierePause(e.evenements, maintenant);
  const enPause = pause?.enCours ?? false;
  const dernierSigne = dernierSigneDeVie(e.tests, e.derniersSignes);
  const vigilance = tendanceVigilance(e.tests);
  const battements = chrono(e.battements, (b) => b.mesureLe);
  const dernierBattement = battements.at(-1) ?? null;
  const avecBatterie = battements.findLast((b) => b.batterie !== null) ?? null;
  const vide = aucuneDonnee(e);
  const constatAucun: Constat = { cle: "aucun:donnee", gravite: "surveiller", message: MESSAGE_AUCUNE_DONNEE };

  const brut: (Constat | null)[] = [
    constatSos(e.evenements),
    ...constatsChutes(e.evenements),
    constatRelance(relanceSansReponseEnCours(e.tests, e.derniersSignes, e.relances), maintenant),
    constatPause(pause),
    vide ? constatAucun : constatInactivite(dernierSigne, pause, maintenant),
    constatVigilance(plusRecent(e.tests), maintenant),
    constatChaleur(e.chaleur),
    constatRalentissement(vigilance),
    constatSilence(dernierBattement, enPause, maintenant),
    constatBatterie(avecBatterie),
    ...constatsRobots(e.robots),
  ];
  const acquittements = new Map(e.acquittements.map((a) => [a.cle, { par: a.par, le: a.le }]));
  const constats: ConstatQg[] = brut
    .filter((c) => c !== null)
    .toSorted((a, b) => ORDRE_GRAVITE[a.gravite] - ORDRE_GRAVITE[b.gravite])
    .map((c) => ({ ...c, acquittement: acquittements.get(c.cle) ?? null }));

  const minutesDepuis = dernierSigne && minutesEcoulees(dernierSigne.date, maintenant);
  const raisonOk = minutesDepuis === null ? "Tout va bien." : `Tout va bien : dernier signe de vie il y a ${minutesDepuis} min.`;
  return {
    genereLe: maintenant.toISOString(),
    statut: statutDe(constats),
    raison: constats[0]?.message ?? raisonOk,
    constats,
    alerteNonAcquittee: constats.some((c) => c.gravite === "alerte" && c.acquittement === null),
    dernierSigne: dernierSigne && { type: dernierSigne.type, date: dernierSigne.date, minutesDepuis: minutesDepuis ?? 0 },
    telephone: {
      dernierBattement: dernierBattement?.mesureLe ?? null,
      minutesDepuisBattement: dernierBattement && minutesEcoulees(dernierBattement.mesureLe, maintenant),
      batterie: avecBatterie?.batterie ? { ...avecBatterie.batterie, mesureeLe: avecBatterie.mesureLe } : null,
      pause: enPause && pause ? pause.pause : null,
    },
    position: positionLaPlusRecente(e.battements, e.evenements),
    trace: trace(battements, maintenant),
    chaleur: e.chaleur,
    robots: [...e.robots],
    trajet: e.trajet,
    vigilance,
    journal: journal(e, acquittements),
    contacts: e.contacts,
  };
}
