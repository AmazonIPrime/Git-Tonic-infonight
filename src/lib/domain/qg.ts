/** Chantier C5 : vigilance et état de l'explorateur suivis par le QG. Fonctions pures, source de vérité. */

export const NIVEAUX = ["bonne", "moyenne", "degradee"] as const;
export type NiveauVigilance = (typeof NIVEAUX)[number];
export const LIBELLES_NIVEAU: Record<NiveauVigilance, string> = { bonne: "bonne", moyenne: "moyenne", degradee: "dégradée" };

/**
 * Seuils de l'équipe sur le temps de réaction médian, mesuré au toucher sur téléphone.
 * Un adulte reposé réagit à un signal visuel en 250 à 350 ms, l'écran tactile ajoute 50 à 100 ms.
 * Au-delà de 500 ms, le test de vigilance psychomotrice (PVT) compte un « décrochage » : à 600 ms, on alerte.
 */
export const SEUIL_BONNE_MS = 450;
export const SEUIL_MOYENNE_MS = 600;
/** Chaque faux départ fait perdre un niveau ; à partir de ce nombre, la vigilance est dégradée d'office. */
export const FAUX_DEPARTS_DEGRADE = 2;

/** Déroulé du test : nombre d'essais et attente aléatoire avant le signal. */
export const NB_ESSAIS = 3;
export const DELAI_MIN_MS = 2000;
export const DELAI_MAX_MS = 6000;

/**
 * Deux appuis à moins de cet écart sont un seul geste (toucher et touche clavier arrivés ensemble) :
 * personne ne réagit deux fois en 100 ms, et le signal n'arrive jamais avant DELAI_MIN_MS.
 */
export const ECART_MIN_GESTES_MS = 100;
/** Touches du clavier qui valent un toucher dans le test de vigilance (valeurs de KeyboardEvent.key). */
export const TOUCHES_REACTION: readonly string[] = [" ", "Enter"];

/** Bornes d'une mesure acceptée par le serveur. */
export const TEMPS_REACTION_MAX_MS = 60_000;
export const ESSAIS_MAX = 10;
export const FAUX_DEPARTS_MAX = 50;

/** Sans aucun signe de vie (test, « Je vais bien », mouvement) depuis ce délai, le QG passe en alerte. */
export const INACTIVITE_MAX_MINUTES = 30;
/** Au-delà de cet âge, un test dégradé ne décrit plus l'état actuel : on demande de le refaire au lieu d'alerter. */
export const ANCIENNETE_MAX_TEST_MINUTES = 120;

/**
 * Téléphone de l'explorateur en « Surveillance active » : sans signe de vie local (mouvement, toucher, check-in, test)
 * depuis ce délai, il demande « Tout va bien ? ». Plus court que INACTIVITE_MAX_MINUTES : l'explorateur peut répondre
 * avant que le QG ne s'inquiète.
 */
export const RELANCE_INACTIVITE_MIN = 20;
/** Sans réponse à la relance pendant ce délai, le téléphone prévient le QG, qui passe en ALERTE sans attendre. */
export const DELAI_REPONSE_MIN = 5;
/** Pendant la relance, vibration et bip reviennent à cet intervalle ; c'est aussi le pas de vérification. */
export const RAPPEL_RELANCE_MS = 10_000;

/** Le QG relit la base à cet intervalle, pour que l'alerte d'inactivité apparaisse sans action de personne. */
export const INTERVALLE_RAFRAICHISSEMENT_QG_MS = 30_000;

/** Alerte du QG : un bip court (Web Audio, sans fichier son) et une vibration, au passage en ALERTE. */
export const FREQUENCE_BIP_HZ = 880;
export const DUREE_BIP_S = 0.4;
export const VOLUME_BIP = 0.3;
export const MOTIF_VIBRATION_ALERTE: readonly number[] = [300, 150, 300];
/** Tant que l'ALERTE dure et que l'opérateur n'a pas touché « Alerte vue », bip et vibration reviennent à cet intervalle. */
export const RAPPEL_ALERTE_MS = 10_000;

/** Accélération (hors gravité, m/s²) à partir de laquelle on parle de mouvement. */
export const SEUIL_MOUVEMENT = 1.5;
/** Plafond enregistré : une chute violente reste un signe de vie, on la garde à cette valeur. */
export const INTENSITE_MAX = 200;
/** Au plus un relevé de mouvement en base par intervalle : pas de flux continu. */
export const ECART_RELEVES_MOUVEMENT_MS = 5 * 60 * 1000;
/** Après un envoi raté (pas de réseau), le téléphone attend ce délai avant de réessayer. */
export const DELAI_REESSAI_MOUVEMENT_MS = 30_000;
/** Sans aucune mesure exploitable passé ce délai, le capteur est déclaré indisponible. */
export const DELAI_PREMIERE_MESURE_MS = 5000;
/** Gravité terrestre (m/s²), retirée quand le téléphone ne donne que l'accélération totale. */
export const GRAVITE = 9.81;

export type ResultatTest = { tempsMedianMs: number; fauxDeparts: number; niveau: NiveauVigilance };
export type TestEnregistre = ResultatTest & { date: string };

export type TypeSigne = "checkin" | "mouvement" | "test";
export type SigneDeVie = { type: TypeSigne; date: string };
/** Relance « Tout va bien ? » restée sans réponse, signalée par le téléphone (table à part : ce n'est pas un signe de vie). */
export type RelanceSansReponse = { date: string };

export const STATUTS = ["ok", "surveiller", "alerte"] as const;
export type Statut = (typeof STATUTS)[number];
/**
 * Constat d'une règle du statut. `cle` est stable d'un rafraîchissement à l'autre (jamais dérivée de l'heure du calcul) :
 * le QG s'en sert comme clé React et comme cible de la prise en charge (voir qg-etat.ts).
 */
export type Constat = { cle: string; gravite: Exclude<Statut, "ok">; message: string };

export type EtatExplorateur = {
  statut: Statut;
  dernierSigne: SigneDeVie | null;
  minutesDepuis: number | null;
  alertes: string[];
};

/** Transforme un tirage aléatoire sur 32 bits (crypto.getRandomValues) en délai d'attente. */
export function delaiAleatoire(tirage: number): number {
  return DELAI_MIN_MS + Math.floor((tirage / 2 ** 32) * (DELAI_MAX_MS - DELAI_MIN_MS));
}

export function mediane(valeurs: readonly number[]): number {
  const tries = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tries.length / 2);
  return tries.length % 2 === 0 ? (tries[milieu - 1] + tries[milieu]) / 2 : tries[milieu];
}

/** Vrai si un appui à `maintenantMs` prolonge le geste compté à `precedentMs` (à ne pas compter deux fois). */
export function memeGeste(precedentMs: number, maintenantMs: number): boolean {
  return maintenantMs - precedentMs < ECART_MIN_GESTES_MS;
}

function rangTemps(medianeMs: number): number {
  if (medianeMs <= SEUIL_BONNE_MS) return 0;
  if (medianeMs <= SEUIL_MOYENNE_MS) return 1;
  return 2;
}

export function classerVigilance(medianeMs: number, fauxDeparts: number): NiveauVigilance {
  if (fauxDeparts >= FAUX_DEPARTS_DEGRADE) return "degradee";
  return NIVEAUX[Math.min(rangTemps(medianeMs) + fauxDeparts, NIVEAUX.length - 1)];
}

function tempsValide(t: unknown): boolean {
  return typeof t === "number" && t > 0 && t <= TEMPS_REACTION_MAX_MS;
}

/** Valide les mesures envoyées par le téléphone et calcule le résultat ; null si elles sont incohérentes. */
export function validerTest(temps: unknown, fauxDeparts: unknown): ResultatTest | null {
  if (!Array.isArray(temps) || temps.length === 0 || temps.length > ESSAIS_MAX) return null;
  if (!temps.every(tempsValide)) return null;
  if (typeof fauxDeparts !== "number" || !Number.isInteger(fauxDeparts)) return null;
  if (fauxDeparts < 0 || fauxDeparts > FAUX_DEPARTS_MAX) return null;
  const tempsMedianMs = Math.round(mediane(temps as number[]));
  return { tempsMedianMs, fauxDeparts, niveau: classerVigilance(tempsMedianMs, fauxDeparts) };
}

type Acceleration = { x: number | null; y: number | null; z: number | null } | null | undefined;

function norme(v: Acceleration): number | null {
  if (v?.x == null || v.y == null || v.z == null) return null;
  return Math.hypot(v.x, v.y, v.z);
}

/**
 * Intensité d'un relevé DeviceMotion (m/s², hors gravité) ; null si le capteur ne donne pas de mesure.
 * Sans accélération pure, on se rabat sur l'accélération totale moins la gravité (approximation simple).
 */
export function intensiteMouvement(acceleration: Acceleration, avecGravite: Acceleration = null): number | null {
  const pure = norme(acceleration);
  const totale = norme(avecGravite);
  if (pure === null && totale === null) return null;
  const valeur = pure ?? Math.abs((totale as number) - GRAVITE);
  return Math.round(valeur * 100) / 100;
}

/** Un mouvement net, et l'heure prévue pour le prochain envoi est atteinte. */
export function envoiMouvementPossible(intensite: number, prochainEnvoiMs: number, maintenantMs: number): boolean {
  return intensite >= SEUIL_MOUVEMENT && maintenantMs >= prochainEnvoiMs;
}

/** Prochain envoi : un intervalle complet après un envoi réussi, DELAI_REESSAI_MOUVEMENT_MS après un échec. */
export function prochainEnvoiMouvement(maintenantMs: number, transmis: boolean): number {
  return maintenantMs + (transmis ? ECART_RELEVES_MOUVEMENT_MS : DELAI_REESSAI_MOUVEMENT_MS);
}

/** Un mouvement net, et le dernier relevé enregistré date d'au moins ECART_RELEVES_MOUVEMENT_MS. */
export function mouvementAEnregistrer(intensite: number, dernierEnvoiMs: number | null, maintenantMs: number): boolean {
  const prochain = dernierEnvoiMs === null ? Number.NEGATIVE_INFINITY : prochainEnvoiMouvement(dernierEnvoiMs, true);
  return envoiMouvementPossible(intensite, prochain, maintenantMs);
}

/** Intensité acceptée par le serveur : un vrai mouvement, plafonné à INTENSITE_MAX ; null sinon. */
export function validerIntensite(v: unknown): number | null {
  if (typeof v !== "number" || Number.isNaN(v) || v < SEUIL_MOUVEMENT) return null;
  return Math.min(v, INTENSITE_MAX);
}

export function plusRecent<T extends { date: string }>(liste: readonly T[]): T | null {
  let retenu: T | null = null;
  for (const element of liste) {
    if (retenu === null || Date.parse(element.date) > Date.parse(retenu.date)) retenu = element;
  }
  return retenu;
}

export function minutesEcoulees(date: string, maintenant: Date): number {
  return Math.max(0, Math.floor((maintenant.getTime() - Date.parse(date)) / 60_000));
}

export function dernierSigneDeVie(tests: readonly TestEnregistre[], signes: readonly SigneDeVie[]): SigneDeVie | null {
  return plusRecent<SigneDeVie>([...signes, ...tests.map((t) => ({ type: "test" as const, date: t.date }))]);
}

/**
 * Dernière relance sans réponse, tant qu'aucune RÉPONSE consciente ne l'a suivie : un check-in (« Je vais bien »,
 * « Oui, je vais bien ») ou un test de vigilance. Un mouvement ne la lève jamais : un téléphone secoué dans un sac
 * ne prouve pas que l'explorateur est conscient. Null sinon.
 */
export function relanceSansReponseEnCours(
  tests: readonly TestEnregistre[],
  signes: readonly SigneDeVie[],
  relances: readonly RelanceSansReponse[],
): RelanceSansReponse | null {
  const relance = plusRecent(relances);
  if (relance === null) return null;
  const reponse = dernierSigneDeVie(
    tests,
    signes.filter((s) => s.type !== "mouvement"),
  );
  return reponse === null || Date.parse(relance.date) > Date.parse(reponse.date) ? relance : null;
}

export function constatRelance(relance: RelanceSansReponse | null, maintenant: Date): Constat | null {
  if (relance === null) return null;
  const minutes = minutesEcoulees(relance.date, maintenant);
  return { cle: `relance:${relance.date}`, gravite: "alerte", message: `L'explorateur ne répond pas à la relance « Tout va bien ? » (signalé il y a ${minutes} min).` };
}

/** Sans signe de vie : à surveiller ; INACTIVITE_MAX_MINUTES et plus depuis le dernier : alerte. */
export function constatActivite(dernierSigne: SigneDeVie | null, maintenant: Date): Constat | null {
  if (dernierSigne === null) return { cle: "aucun:signe", gravite: "surveiller", message: "Aucun signe de vie enregistré pour l'instant." };
  const minutes = minutesEcoulees(dernierSigne.date, maintenant);
  if (minutes < INACTIVITE_MAX_MINUTES) return null;
  return { cle: `inactivite:${dernierSigne.date}`, gravite: "alerte", message: `Aucun signe de vie depuis ${minutes} min.` };
}

export function constatVigilance(test: TestEnregistre | null, maintenant: Date): Constat | null {
  if (test === null) return null;
  const cle = `vigilance:${test.date}`;
  if (test.niveau === "degradee") {
    const minutes = minutesEcoulees(test.date, maintenant);
    if (minutes <= ANCIENNETE_MAX_TEST_MINUTES) return { cle, gravite: "alerte", message: "Dernier test : vigilance dégradée." };
    return { cle, gravite: "surveiller", message: `Dernier test ancien (dégradé il y a ${minutes} min) : refais le test.` };
  }
  if (test.niveau === "moyenne") return { cle, gravite: "surveiller", message: "Dernier test : vigilance moyenne." };
  return null;
}

/** Statut le plus grave d'une liste de constats (ok sans constat). */
export function statutDe(constats: readonly Pick<Constat, "gravite">[]): Statut {
  return STATUTS[Math.max(0, ...constats.map((c) => STATUTS.indexOf(c.gravite)))];
}

/**
 * Vrai seulement quand le statut entre en ALERTE par rapport au rendu précédent : pas à chaque
 * rafraîchissement d'une alerte qui dure, ni à l'ouverture de la page (pas de rendu précédent).
 */
export function passeEnAlerte(precedent: Statut | null, actuel: Statut): boolean {
  return precedent !== null && precedent !== "alerte" && actuel === "alerte";
}

/** Sonnerie à prévoir : tout de suite (entrée en ALERTE), puis toutes les `rappelMs` (null : silence). */
export type PlanSonnerie = { immediate: boolean; rappelMs: number | null };

/**
 * Quand faire sonner le QG. En ALERTE non vue : un rappel toutes les RAPPEL_ALERTE_MS, et une sonnerie immédiate
 * à l'entrée en ALERTE. Une alerte déjà en cours à l'ouverture de la page n'est pas vue pour autant : elle sonne
 * au premier rappel. « Alerte vue » ne vaut que pour cette alerte : tout changement de statut l'efface.
 */
export function planifierSonnerie(precedent: Statut | null, actuel: Statut, vue: boolean): PlanSonnerie {
  if (actuel !== "alerte" || vue) return { immediate: false, rappelMs: null };
  return { immediate: passeEnAlerte(precedent, actuel), rappelMs: RAPPEL_ALERTE_MS };
}

/**
 * État de l'explorateur vu du QG, à l'instant « maintenant ». Une relance « Tout va bien ? » restée sans réponse
 * met en ALERTE tout de suite, sans attendre INACTIVITE_MAX_MINUTES, jusqu'au check-in ou test qui y répond.
 */
export function evaluerEtat(
  tests: readonly TestEnregistre[],
  signes: readonly SigneDeVie[],
  maintenant: Date,
  relances: readonly RelanceSansReponse[] = [],
): EtatExplorateur {
  const dernierTest = plusRecent(tests);
  const dernierSigne = dernierSigneDeVie(tests, signes);
  const minutesDepuis = dernierSigne ? minutesEcoulees(dernierSigne.date, maintenant) : null;
  const constats = [
    constatRelance(relanceSansReponseEnCours(tests, signes, relances), maintenant),
    constatActivite(dernierSigne, maintenant),
    constatVigilance(dernierTest, maintenant),
  ].filter((c) => c !== null);
  const statut = statutDe(constats);
  return { statut, dernierSigne, minutesDepuis, alertes: constats.map((c) => c.message) };
}

/** Ce que le téléphone retient de la relance en cours. */
export type SuiviRelance = {
  /** Dernier signe de vie local (ms) : mouvement, toucher, check-in, test, ou réponse à la relance. */
  dernierSigneMs: number;
  /** Moment (ms) où « Tout va bien ? » est devenu visible, ou l'est redevenu ; null tant qu'il ne l'a pas été. */
  afficheeMs: number | null;
  /** Le QG a déjà été prévenu pour cette relance. */
  declaree: boolean;
};

/** Nouveau départ après un signe de vie local : plus de relance en cours. */
export function suiviDepuis(signeMs: number): SuiviRelance {
  return { dernierSigneMs: signeMs, afficheeMs: null, declaree: false };
}

/** calme : rien à demander ; relance : « Tout va bien ? » affiché ; sans_reponse : délai de réponse écoulé. */
export type PhaseRelance = "calme" | "relance" | "sans_reponse";
export type EtatRelance = {
  phase: PhaseRelance;
  /** Heure (ms) où, sans réponse, le QG est prévenu ; null tant que la relance n'a pas été vue écran allumé. */
  limiteReponseMs: number | null;
  /** Vrai quand le téléphone doit prévenir le QG maintenant. */
  declarer: boolean;
};

/** Ce qui se passe à l'instant du calcul : page visible ou non, et retour sur la page (visibilitychange). */
export type InstantRelance = { maintenantMs: number; visible: boolean; retourVisible?: boolean };

/** Vrai quand la relance est due : RELANCE_INACTIVITE_MIN sans signe de vie local. */
export function relanceDue(dernierSigneMs: number, maintenantMs: number): boolean {
  return maintenantMs >= dernierSigneMs + RELANCE_INACTIVITE_MIN * 60_000;
}

/**
 * Relance de l'explorateur, calculée sur son téléphone à partir des seuls horodatages : un minuteur ralenti
 * (écran verrouillé, appli en arrière-plan) ne fausse rien, il suffit de recalculer au retour.
 * Le délai de réponse ne court que relance vue : il part du premier affichage écran visible, et repart de chaque
 * retour sur la page (déverrouiller prouve que l'explorateur est là, il doit pouvoir répondre). Page cachée (écran
 * verrouillé, autre onglet), on ne prévient jamais le QG : l'alerte d'inactivité du QG prend le relais.
 */
export function avancerRelance(suivi: SuiviRelance, instant: InstantRelance): { suivi: SuiviRelance; etat: EtatRelance } {
  const { maintenantMs, visible, retourVisible = false } = instant;
  if (!relanceDue(suivi.dernierSigneMs, maintenantMs)) {
    return { suivi, etat: { phase: "calme", limiteReponseMs: null, declarer: false } };
  }
  const afficheeMs = visible && (retourVisible || suivi.afficheeMs === null) ? maintenantMs : suivi.afficheeMs;
  const limiteReponseMs = afficheeMs === null ? null : afficheeMs + DELAI_REPONSE_MIN * 60_000;
  const phase: PhaseRelance = limiteReponseMs !== null && maintenantMs >= limiteReponseMs ? "sans_reponse" : "relance";
  return {
    suivi: { ...suivi, afficheeMs },
    etat: { phase, limiteReponseMs, declarer: phase === "sans_reponse" && visible && !suivi.declaree },
  };
}

export type OptionsHorodatage = {
  /** Fuseau IANA (ex. « UTC ») ; absent, c'est celui du téléphone qui affiche. */
  fuseau?: string;
  /** Faux : l'heure seule (HH:MM). Vrai par défaut : « JJ/MM à HH:MM ». */
  jour?: boolean;
};

/** Seule mise en forme des dates du QG : « 03/12 à 21:55 », ou « 21:55 » sans le jour, en français. */
export function formaterHorodatage(date: Date | string, { fuseau, jour = true }: OptionsHorodatage = {}): string {
  const parties = new Intl.DateTimeFormat("fr-FR", {
    timeZone: fuseau,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(date));
  const valeur = (type: Intl.DateTimeFormatPartTypes) => parties.find((p) => p.type === type)?.value ?? "";
  const heure = `${valeur("hour")}:${valeur("minute")}`;
  return jour ? `${valeur("day")}/${valeur("month")} à ${heure}` : heure;
}

/* Un message rendu par le serveur ne connaît pas le fuseau de l'opérateur : il porte ses heures sous la forme
 * `[[date ISO]]`, que l'affichage remplace par l'heure du navigateur (voir MessageQg) et que le texte brut écrit en UTC. */
const MARQUE_DATE = /\[\[(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\]\]/;

/** Date ISO marquée dans un message, à écrire à la place de l'heure. */
export function dateMarquee(iso: string): string {
  return `[[${iso}]]`;
}

/** Morceaux d'un message : texte, ou date marquée ; les dates sont aux rangs impairs. */
export function decouperMessage(message: string): { texte: string; date: boolean }[] {
  return message
    .split(MARQUE_DATE)
    .map((morceau, i) => ({ texte: morceau, date: i % 2 === 1 }))
    .filter((m) => m.texte !== "");
}

/** Le message en texte brut (étiquettes, lecteurs d'écran) : les heures y sont en UTC, dites. */
export function messageEnTexte(message: string): string {
  return decouperMessage(message)
    .map((m) => (m.date ? `${formaterHorodatage(m.texte, { fuseau: "UTC", jour: false })} UTC` : m.texte))
    .join("");
}
