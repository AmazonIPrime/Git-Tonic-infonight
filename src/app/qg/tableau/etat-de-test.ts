/** Pour les TESTS seulement : un état consolidé vide et complet, à surcharger champ par champ. */
import type { EntreeJournal, EtatConsolide } from "@/lib/domain/qg-contrat";

export const GENERE_LE = "2026-12-04T01:00:00.000Z";

export function etatDeTest(surcharge: Partial<EtatConsolide> = {}): EtatConsolide {
  return {
    genereLe: GENERE_LE,
    statut: "surveiller",
    raison: "Aucune donnée reçue du téléphone de l'explorateur : active la télé-assistance sur son téléphone (page Ce téléphone).",
    constats: [
      {
        cle: "aucun:donnee",
        gravite: "surveiller",
        message: "Aucune donnée reçue du téléphone de l'explorateur : active la télé-assistance sur son téléphone (page Ce téléphone).",
        acquittement: null,
      },
    ],
    alerteNonAcquittee: false,
    dernierSigne: null,
    telephone: { dernierBattement: null, minutesDepuisBattement: null, batterie: null, pause: null },
    position: null,
    trace: [],
    chaleur: null,
    robots: [],
    trajet: null,
    vigilance: { serie: [], dernier: null, moyenneMs: null, ecartPourcent: null, ralentissement: false },
    journal: [],
    contacts: { liste: [], misAJourLe: null },
    ...surcharge,
  };
}

export function entreeDeTest(surcharge: Partial<EntreeJournal> & Pick<EntreeJournal, "id" | "type">): EntreeJournal {
  return {
    date: "2026-12-04T00:50:00.000Z",
    titre: surcharge.type,
    detail: null,
    gravite: "info",
    position: null,
    acquittement: null,
    clos: null,
    idEvenement: null,
    ...surcharge,
  };
}
