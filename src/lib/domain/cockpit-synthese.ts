/**
 * Chantier C1 : ce que le cockpit conclut des données réelles (verdict, fenêtre fraîche, eau, alertes, trajet).
 * Fonctions pures. Règle de sûreté : une donnée absente ne donne jamais un verdict vert ni une valeur inventée.
 */

import {
  dangersMeteo,
  distanceKm,
  heureCourte,
  SEUILS,
  type Heure,
  type Journee,
  type MeteoRecue,
  type Position,
  type Releve,
  type TypeDanger,
} from "./cockpit";
import { calculerEcheance, estUrgent, libelleEcheance, type SuiviProtocole } from "./protocoles";
import {
  constantesValides,
  dateLisible,
  evaluerRisque,
  indiceChaleur,
  paliers,
  REGLE,
  type ConstantesDatees,
  type Jour,
  type Risque,
} from "./sante";
import type { AlerteRobot } from "./sante-robots";

const HEURE_MS = 60 * 60 * 1000;
/** Un danger annoncé dans les 2 heures qui viennent ne laisse pas le temps de partir et de rentrer. */
export const HORIZON_REPORT_HEURES = 2;
/** Marche fraîche : air sous le premier palier de précaution de l'indice de chaleur NOAA (27 °C). */
export const SEUIL_FRAIS_CELSIUS = REGLE.paliersIndiceChaleur[0];

export type NiveauVerdict = "abri" | "reporter" | "prudence" | "partir" | "inconnu";
export type Verdict = { niveau: NiveauVerdict; titre: string; raison: string };

const TITRES: Record<NiveauVerdict, string> = {
  abri: "Abrite-toi maintenant",
  reporter: "Ne pars pas maintenant",
  prudence: "Pars avec prudence",
  partir: "Tu peux partir",
  inconnu: "Pas de verdict possible",
};
const PHRASES_DANGER: Record<TypeDanger, { maintenant: string; plusTard: string }> = {
  orage: { maintenant: "Orage en cours", plusTard: "Orage annoncé" },
  chaleur: { maintenant: `Chaleur de ${SEUILS.chaleurCelsius} °C ou plus en ce moment`, plusTard: `Chaleur de ${SEUILS.chaleurCelsius} °C ou plus annoncée` },
  vent: { maintenant: `Vent de ${SEUILS.ventKmh} km/h ou plus en ce moment`, plusTard: `Vent de ${SEUILS.ventKmh} km/h ou plus annoncé` },
};

const verdict = (niveau: NiveauVerdict, raison: string): Verdict => ({ niveau, titre: TITRES[niveau], raison });
const repere = (heure: string) => Date.parse(`${heure}Z`);

export type EntreeVerdict = {
  position: Position | null;
  meteo: MeteoRecue | null;
  maintenant: Date;
  /** Alertes des robots non traitées (déjà triées par gravité). */
  robots: readonly AlerteRobot[];
  /** Risque de coup de chaleur calculé avec des constantes récentes ; null sans constantes valides. */
  risque: Risque | null;
};

/** Distance entre la position demandée et celle du relevé, si elle dépasse le seuil « autre lieu » ; null sinon. */
export function ecartAutreLieu(ici: Position, meteo: MeteoRecue): number | null {
  const km = distanceKm(ici, meteo.position);
  return km < SEUILS.autreLieuKm ? null : km;
}

function danger(releve: Releve, maintenantLocal: number) {
  const premier = dangersMeteo(releve)
    .map((d) => ({ ...d, debut: repere(d.heure) }))
    .toSorted((a, b) => a.debut - b.debut)[0];
  return premier && { type: premier.type, heure: premier.heure, enCours: premier.debut <= maintenantLocal, dans: premier.debut - maintenantLocal };
}

function verdictRobots(robots: readonly AlerteRobot[]): { rouge: Verdict | null; autre: Verdict | null } {
  const rouge = robots.find((r) => r.rouge);
  const autre = robots.find((r) => !r.rouge);
  return {
    rouge: rouge ? verdict("reporter", `Alerte active : ${rouge.titre}.`) : null,
    autre: autre ? verdict("prudence", `Alerte active : ${autre.titre}.`) : null,
  };
}

function verdictAvecMeteo(meteo: MeteoRecue, e: EntreeVerdict): Verdict {
  const { releve } = meteo;
  const ecoule = Math.max(0, e.maintenant.getTime() - Date.parse(meteo.recu));
  const d = danger(releve, repere(releve.actuel.heure) + ecoule);
  const robots = verdictRobots(e.robots);
  if (d?.enCours) return verdict("abri", `${PHRASES_DANGER[d.type].maintenant} : mets-toi à l'abri.`);
  const sante = verdictRisque(e.risque);
  if (sante) return sante;
  if (d && d.dans <= HORIZON_REPORT_HEURES * HEURE_MS) {
    return verdict("reporter", `${PHRASES_DANGER[d.type].plusTard} à partir de ${heureCourte(d.heure)}.`);
  }
  if (robots.rouge) return robots.rouge;
  if (releve.previsions.length === 0) {
    const raison = releve.actuelPerime ? "Prévision périmée" : "Aucune prévision reçue";
    return verdict("inconnu", `${raison} : aucun danger à venir ne peut être exclu.`);
  }
  if (d) return verdict("prudence", `${PHRASES_DANGER[d.type].plusTard} à partir de ${heureCourte(d.heure)} : rentre avant.`);
  if (robots.autre) return robots.autre;
  if (!meteo.enDirect) return verdict("prudence", `Météo de secours, dernière donnée reçue le ${dateLisible(meteo.recu)} : vérifie le ciel.`);
  if (releve.actuelPerime) return verdict("prudence", "La mesure actuelle est ancienne : vérifie le ciel.");
  return verdict("partir", `Aucun danger annoncé sur les ${releve.previsions.length} h de prévision.`);
}

function verdictRisque(risque: Risque | null): Verdict | null {
  return risque?.reporter ? verdict("reporter", `Risque de coup de chaleur ${risque.niveau} d'après tes dernières constantes.`) : null;
}

/** Raison pour laquelle la météo ne peut pas servir ici, null si elle décrit le lieu. */
function raisonSansMeteo(e: EntreeVerdict): string | null {
  if (!e.position) return "Position inconnue : localise-toi pour connaître la météo de ton lieu.";
  if (!e.meteo) return "Météo injoignable et aucune donnée déjà reçue : aucun danger ne peut être exclu.";
  const km = ecartAutreLieu(e.position, e.meteo);
  return km === null ? null : `Le dernier relevé météo a été pris à ${Math.round(km)} km de toi : il ne décrit pas ton lieu.`;
}

/**
 * Verdict en tête du cockpit : puis-je partir, dois-je m'abriter, et pourquoi en une phrase.
 * Sans météo utilisable, les dangers qui n'en dépendent pas (constantes de santé, robot en alerte rouge) restent annoncés.
 */
export function rendreVerdict(e: EntreeVerdict): Verdict {
  const sansMeteo = raisonSansMeteo(e);
  if (sansMeteo === null && e.meteo) return verdictAvecMeteo(e.meteo, e);
  return verdictRisque(e.risque) ?? verdictRobots(e.robots).rouge ?? verdict("inconnu", sansMeteo ?? "");
}

/** Heures encore valables sans doublon : la mesure actuelle (si elle n'est pas périmée), puis les prévisions qui la suivent. */
function heuresAVenir({ actuel, previsions, actuelPerime }: Releve): Heure[] {
  return actuelPerime ? previsions : [actuel, ...previsions.filter((p) => p.heure > actuel.heure)];
}

export type Fenetre = { debut: string; fin: string; /** La prévision s'arrête avant la fin du frais. */ ouverte: boolean };
export type ProchainesHeures = {
  /** null : aucune heure sous le seuil (ou aucune donnée, voir `nombre`). */
  fenetre: Fenetre | null;
  pic: { heure: string; temperature: number } | null;
  /** Nombre d'heures de prévision utilisées. */
  nombre: number;
};

function premiereFenetre(heures: readonly Heure[]): Fenetre | null {
  const debut = heures.findIndex((h) => h.temperature < SEUIL_FRAIS_CELSIUS);
  if (debut < 0) return null;
  const apres = heures.slice(debut).findIndex((h) => h.temperature >= SEUIL_FRAIS_CELSIUS);
  const dernier = apres < 0 ? heures.length - 1 : debut + apres - 1;
  return { debut: heureCourte(heures[debut].heure), fin: heureCourte(heures[dernier].heure), ouverte: apres < 0 };
}

/** Première fenêtre de marche fraîche (air sous 27 °C) et pic de température des heures à venir. */
export function prochainesHeures(releve: Releve): ProchainesHeures {
  const heures = heuresAVenir(releve);
  if (heures.length === 0) return { fenetre: null, pic: null, nombre: 0 };
  const chaude = heures.reduce((max, h) => (h.temperature > max.temperature ? h : max), heures[0]);
  return { fenetre: premiereFenetre(heures), pic: { heure: heureCourte(chaude.heure), temperature: chaude.temperature }, nombre: heures.length };
}

export type BesoinEau = { litres: number; indice: number; temperatureMax: number; humiditeMin: number };

/** Besoin en eau sur 24 h : même règle que la page Santé (indice de chaleur NOAA du jour, paliers de REGLE). */
export function besoinEau(journee: Journee | null | undefined): BesoinEau | null {
  if (!journee || journee.temperatureMax === null || journee.humiditeMin === null) return null;
  const indice = indiceChaleur(journee.temperatureMax, journee.humiditeMin);
  const litres = REGLE.besoinEauLitres[paliers(indice, REGLE.paliersIndiceChaleur)];
  return { litres, indice, temperatureMax: journee.temperatureMax, humiditeMin: journee.humiditeMin };
}

/** Le jour au format de la page Santé, seulement si toutes ses valeurs sont connues. */
function jourSante(j: Journee | null | undefined): Jour | null {
  if (!j || j.temperatureMax === null || j.temperatureMin === null) return null;
  if (j.humiditeMin === null || j.humiditeMax === null || j.ventMax === null) return null;
  return { date: j.date, temperatureMax: j.temperatureMax, temperatureMin: j.temperatureMin, humiditeMin: j.humiditeMin, humiditeMax: j.humiditeMax, ventMax: j.ventMax };
}

/** Risque de coup de chaleur (règle de la page Santé), seulement avec des constantes assez récentes ; sinon null. */
export function risqueDepuisConstantes(journee: Journee | null | undefined, derniere: ConstantesDatees | undefined, maintenant: Date): Risque | null {
  const constantes = constantesValides(derniere, maintenant);
  return constantes ? evaluerRisque(jourSante(journee), constantes) : null;
}

export type AlerteVue = {
  cle: string;
  niveau: "danger" | "prudence";
  titre: string;
  detail: string | null;
  /** D'où vient l'alerte. */
  source: string;
  /** Quand elle a été émise, relevée ou quand elle est due. */
  quand: string;
};

export type ProtocoleSuivi = SuiviProtocole & { id: number; nom: string };

function alertesMeteo(meteo: MeteoRecue, messages: readonly string[]): AlerteVue[] {
  const source = meteo.enDirect ? "Météo (Open-Meteo)" : "Météo de secours";
  const quand = `reçue le ${dateLisible(meteo.recu)}`;
  return messages.map((titre) => ({ cle: `meteo-${titre}`, niveau: titre.startsWith("Prévision périmée") ? "prudence" : "danger", titre, detail: null, source, quand }));
}

function alertesRobots(robots: readonly AlerteRobot[]): AlerteVue[] {
  return robots.map((r) => ({
    cle: `robot-${r.id}`,
    niveau: r.rouge ? "danger" : "prudence",
    titre: r.titre,
    detail: r.ancienne ? "Ancienne, à vérifier." : null,
    source: `Robot ${r.robot}`,
    quand: `signalée le ${dateLisible(r.signale)}`,
  }));
}

function alertesProtocoles(protocoles: readonly ProtocoleSuivi[], maintenant: Date): AlerteVue[] {
  return protocoles.flatMap((p) => {
    const e = calculerEcheance(p, maintenant);
    if (!estUrgent(e)) return [];
    const quand = "date" in e ? `échéance le ${e.date}` : `dernière exécution le ${dateLisible(p.derniereExecution ?? "")}`;
    return [{ cle: `protocole-${p.id}`, niveau: "prudence" as const, titre: p.nom, detail: libelleEcheance(e), source: "Protocoles", quand }];
  });
}

/**
 * Alertes actives avec leur source et leur heure : météo (messages déjà calculés par `alertes`, seulement si le relevé
 * décrit le lieu), robots non traités, protocoles en retard ou à refaire. Les plus graves d'abord.
 */
export function alertesActives(entree: {
  meteo: MeteoRecue | null;
  messagesMeteo: readonly string[];
  robots: readonly AlerteRobot[];
  protocoles: readonly ProtocoleSuivi[];
  maintenant: Date;
}): AlerteVue[] {
  const toutes = [
    ...(entree.meteo ? alertesMeteo(entree.meteo, entree.messagesMeteo) : []),
    ...alertesRobots(entree.robots),
    ...alertesProtocoles(entree.protocoles, entree.maintenant),
  ];
  return toutes.toSorted((a, b) => Number(b.niveau === "danger") - Number(a.niveau === "danger"));
}

export type TrajetSuivant = { id: number; nom: string; creeLe: string; distanceM: number; dureeH: number };

/** Le trajet enregistré s'ouvre sur la carte, GPS lancé (contrat d'adresse de /carte). */
export const lienGpsTrajet = (id: number) => `/carte?trajet=${id}`;
export const LIEN_PREPARER_TRAJET = "/carte?chercher=1";
