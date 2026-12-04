import { type MeteoRecue } from "@/lib/domain/cockpit";
import { prochainesHeures, type Fenetre, SEUIL_FRAIS_CELSIUS } from "@/lib/domain/cockpit-synthese";
import { BoiteCockpit, Chiffre, GRILLE_CHIFFRES } from "./boite-cockpit";
import { heureOuNull, nombreOuNull, sourceMeteo, visibilite } from "./format";

/** Température ressentie, vent, rafales, UV, visibilité, humidité : chaque champ que la source ne donne pas reste « Indisponible ». */
export function BoiteConditions({ meteo }: Readonly<{ meteo: MeteoRecue | null }>) {
  const actuel = meteo?.releve.actuel;
  const vue = visibilite(actuel?.visibiliteM);
  return (
    <BoiteCockpit id="conditions" titre="Conditions maintenant" source={sourceMeteo(meteo)}>
      {meteo?.releve.actuelPerime && <p className="mb-3 font-semibold">Mesure ancienne, ne décrit plus le temps actuel :</p>}
      <dl className={GRILLE_CHIFFRES}>
        <Chiffre libelle="Température ressentie" valeur={nombreOuNull(actuel?.ressentie)} unite="°C" note={actuel ? `Air : ${actuel.temperature} °C` : undefined} />
        <Chiffre libelle="Vent" valeur={nombreOuNull(actuel?.vent)} unite="km/h" />
        <Chiffre libelle="Rafales" valeur={nombreOuNull(actuel?.rafales)} unite="km/h" />
        <Chiffre libelle="Indice UV" valeur={nombreOuNull(actuel?.uv)} />
        <Chiffre libelle="Visibilité" valeur={vue?.valeur ?? null} unite={vue?.unite} />
        <Chiffre libelle="Humidité" valeur={nombreOuNull(actuel?.humidite)} unite="%" />
      </dl>
    </BoiteCockpit>
  );
}

const texteFenetre = (f: Fenetre | null) => (f ? `${f.debut} à ${f.fin}` : "Aucune");

function noteFenetre(f: Fenetre | null): string {
  if (!f) return `Toutes les heures sont à ${SEUIL_FRAIS_CELSIUS} °C ou plus.`;
  return f.ouverte ? "La prévision s'arrête là, la suite est inconnue." : `Air sous ${SEUIL_FRAIS_CELSIUS} °C.`;
}

/** Première fenêtre de marche fraîche et pic de température des heures à venir. */
export function BoiteHeures({ meteo }: Readonly<{ meteo: MeteoRecue | null }>) {
  const heures = meteo ? prochainesHeures(meteo.releve) : null;
  const connu = heures !== null && heures.nombre > 0;
  const fenetre = heures?.fenetre ?? null;
  const source = connu ? `${sourceMeteo(meteo)} Prévision sur ${heures.nombre} h.` : sourceMeteo(meteo);
  return (
    <BoiteCockpit id="heures" titre="Prochaines heures" source={source}>
      <dl className={GRILLE_CHIFFRES}>
        <Chiffre libelle="Marche fraîche" valeur={connu ? texteFenetre(fenetre) : null} note={connu ? noteFenetre(fenetre) : undefined} />
        <Chiffre libelle="Pic de chaleur" valeur={nombreOuNull(heures?.pic?.temperature)} unite="°C" note={heures?.pic ? `Air, à ${heures.pic.heure}` : undefined} />
      </dl>
    </BoiteCockpit>
  );
}

/** Lever et coucher du soleil du jour, à l'heure locale du lieu. */
export function BoiteSoleil({ meteo }: Readonly<{ meteo: MeteoRecue | null }>) {
  const journee = meteo?.releve.journee;
  return (
    <BoiteCockpit id="soleil" titre="Lever et coucher du soleil" source={sourceMeteo(meteo)}>
      <dl className={GRILLE_CHIFFRES}>
        <Chiffre libelle="Lever" valeur={heureOuNull(journee?.lever)} note={journee?.lever ? "Heure locale" : undefined} />
        <Chiffre libelle="Coucher" valeur={heureOuNull(journee?.coucher)} note={journee?.coucher ? "Heure locale" : undefined} />
      </dl>
    </BoiteCockpit>
  );
}
