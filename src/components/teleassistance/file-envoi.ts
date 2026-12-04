import type { BattementEntrant, EvenementEntrant, PositionEntrante, ReponseEnvoi, TypeEvenement } from "@/lib/domain/qg-contrat";
import { ajouterAFile, corpsDuPaquet, paquetSuivant, retirerTraites, type ElementFile, type Paquet } from "@/lib/domain/qg-telephone";
import { validerIdClient } from "@/lib/domain/qg-validation";
import { nouvelId } from "./identifiant";
import { creerMagasinLocal, creerMagasinMemoire, estObjet, useMagasin } from "./magasin";

/**
 * File d'envoi hors ligne du téléphone : chaque battement et chaque événement y entre avec son id et son horodatage
 * d'ORIGINE, puis part vers /api/qg/* dès que le réseau le permet. La file garde des données, jamais des fonctions :
 * elle se rejoue telle quelle après un déploiement (les identifiants de Server Action, eux, changent à chaque build).
 */
export const CLE_FILE = "qg-file-envoi";
/** Heure (ms) du dernier envoi réussi : « QG informé il y a 2 min ». */
export const CLE_DERNIER_ENVOI = "qg-dernier-envoi";
/** Au plus autant de paquets par vidage : une file de 300 éléments part en quelques requêtes, sans boucle sans fin. */
const PAQUETS_PAR_VIDAGE = 20;

function analyserFile(brut: unknown): ElementFile[] {
  if (!Array.isArray(brut)) return [];
  return brut.filter(
    (e): e is ElementFile =>
      estObjet(e) && (e.route === "battement" || e.route === "evenement") && estObjet(e.donnee) && typeof e.donnee.id === "string",
  );
}

const AUCUN: ElementFile[] = [];
export const magasinFile = creerMagasinLocal<ElementFile[]>(CLE_FILE, analyserFile, AUCUN);
export const magasinDernierEnvoi = creerMagasinLocal<number | null>(
  CLE_DERNIER_ENVOI,
  (brut) => (typeof brut === "number" && Number.isFinite(brut) ? brut : null),
  null,
);
/** Le dernier essai d'envoi a échoué (réseau, serveur en panne) : la file attend le retour du réseau. */
export const magasinEchec = creerMagasinMemoire(false);

let enVol: Promise<void> | null = null;

function lireReponse(v: unknown): ReponseEnvoi | null {
  if (!estObjet(v) || !Array.isArray(v.acceptes) || !Array.isArray(v.refuses)) return null;
  const chaines = (l: unknown[]) => l.filter((x): x is string => typeof x === "string");
  return { acceptes: chaines(v.acceptes), refuses: chaines(v.refuses) };
}

/**
 * Envoie un paquet. 200 avec une réponse lisible : on retire les ids que le serveur cite (acceptés ou refusés) et ceux
 * dont le format ne pourra jamais être cité (illisibles pour lui). 200 illisible ou venu d'une redirection (page de
 * connexion d'un proxy, portail captif) : le serveur n'a rien confirmé, on garde tout. 400 / 413 : le paquet est refusé
 * en bloc, on le jette (sinon il bloquerait la file pour toujours). Réseau coupé, 5xx, route absente (ancien
 * déploiement) : on garde tout pour plus tard.
 */
async function envoyer(file: readonly ElementFile[], paquet: Paquet): Promise<ReponseEnvoi | null> {
  try {
    const reponse = await fetch(`/api/qg/${paquet.route}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpsDuPaquet(file, paquet)),
      cache: "no-store",
    });
    if (reponse.status === 400 || reponse.status === 413) return { acceptes: [], refuses: paquet.ids };
    if (!reponse.ok || reponse.redirected) return null;
    const lue = lireReponse(await reponse.json().catch(() => null));
    if (lue === null) return null;
    // Un id au format invalide n'est jamais cité par le serveur : le garder bloquerait la file.
    const illisibles = paquet.ids.filter((id) => validerIdClient(id) === null);
    return { acceptes: lue.acceptes, refuses: [...lue.refuses, ...illisibles] };
  } catch {
    return null;
  }
}

async function vider(): Promise<void> {
  for (let i = 0; i < PAQUETS_PAR_VIDAGE; i += 1) {
    const file = magasinFile.lire();
    const paquet = paquetSuivant(file);
    if (paquet === null) return;
    const traites = await envoyer(file, paquet);
    if (traites === null) {
      magasinEchec.ecrire(true);
      return;
    }
    // Relire la file : des éléments ont pu y entrer pendant l'envoi.
    magasinFile.ecrire(retirerTraites(magasinFile.lire(), traites));
    magasinDernierEnvoi.ecrire(Date.now());
    magasinEchec.ecrire(false);
  }
}

/** Vide la file vers le serveur ; un seul vidage à la fois (le layout et la page peuvent le demander ensemble). */
export function viderFile(): Promise<void> {
  enVol ??= vider().finally(() => {
    enVol = null;
  });
  return enVol;
}

/** Met en file puis tente l'envoi tout de suite. */
export function mettreEnFile(element: ElementFile): Promise<void> {
  magasinFile.ecrire(ajouterAFile(magasinFile.lire(), element));
  return viderFile();
}

/** Encore en file (pas parti ou pas confirmé par le serveur). */
export function enAttente(id: string): boolean {
  return magasinFile.lire().some((e) => e.donnee.id === id);
}

/** Événement de l'explorateur, horodaté maintenant, mis en file ; renvoie son id. */
export function envoyerEvenement(
  type: TypeEvenement,
  options: { position?: PositionEntrante | null; date?: number; jusqua?: string | null; cible?: string | null } = {},
): string {
  const donnee: EvenementEntrant = {
    id: nouvelId(),
    type,
    date: new Date(options.date ?? Date.now()).toISOString(),
    position: options.position ?? null,
  };
  if (options.jusqua !== undefined) donnee.jusqua = options.jusqua;
  if (options.cible !== undefined) donnee.cible = options.cible;
  void mettreEnFile({ route: "evenement", donnee });
  return donnee.id;
}

/** Battement du téléphone mis en file. */
export function envoyerBattement(donnee: BattementEntrant): void {
  void mettreEnFile({ route: "battement", donnee });
}

/** Nombre d'envois en attente, et état du dernier essai. */
export function useFileEnvoi(): { enAttente: number; echec: boolean; dernierEnvoiMs: number | null } {
  const file = useMagasin(magasinFile);
  const echec = useMagasin(magasinEchec);
  const dernierEnvoiMs = useMagasin(magasinDernierEnvoi);
  return { enAttente: file.length, echec, dernierEnvoiMs };
}
