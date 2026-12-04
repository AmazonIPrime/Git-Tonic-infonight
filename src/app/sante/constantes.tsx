import type { Position } from "@/lib/domain/cockpit";
import { BORNES, dateLisible, LIBELLES_SYMPTOMES, SYMPTOMES, type ConstantesDatees } from "@/lib/domain/sante";
import { enregistrer } from "./actions";
import { BoutonEnvoi } from "./bouton-envoi";
import { CHAMP, ChampsPosition } from "./champs";
import { ChampPouls } from "./pouls-camera";

export function FormulaireConstantes({ erreur, position }: Readonly<{ erreur: boolean; position: Position | null }>) {
  const { frequenceCardiaque: fc, eauLitres: eau } = BORNES;
  return (
    <form action={enregistrer} className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Saisir mes constantes</h2>
      <ChampsPosition position={position} />
      {erreur && (
        <p role="alert">
          Saisie invalide : fréquence cardiaque entière de {fc.min} à {fc.max} bpm, eau de {eau.min} à {eau.max} L.
        </p>
      )}
      <ChampPouls />
      <label>
        Eau bue sur les dernières 24 h (litres)
        <input className={CHAMP} name="eauLitres" type="number" min={eau.min} max={eau.max} step="0.1" required />
      </label>
      <fieldset>
        <legend>Symptômes ressentis</legend>
        {SYMPTOMES.map((s) => (
          <label key={s} className="flex items-center gap-3 py-2">
            <input className="h-6 w-6" type="checkbox" name="symptomes" value={s} /> {LIBELLES_SYMPTOMES[s]}
          </label>
        ))}
      </fieldset>
      <BoutonEnvoi texte="Enregistrer" />
    </form>
  );
}

export function HistoriqueConstantes({ historique }: Readonly<{ historique: readonly ConstantesDatees[] }>) {
  return (
    <section>
      <h2 className="text-xl font-bold">Dernières saisies</h2>
      {historique.length === 0 && <p>Aucune constante saisie.</p>}
      <ul>
        {historique.map((c) => (
          <li key={c.id} className="border-b py-1">
            {dateLisible(c.saisie)} : {c.frequenceCardiaque} bpm{c.sourcePouls === "camera" && " (mesuré par caméra)"}, {c.eauLitres} L d&apos;eau
            {c.symptomes.length > 0 && `, ${c.symptomes.map((s) => LIBELLES_SYMPTOMES[s]).join(", ")}`}
          </li>
        ))}
      </ul>
    </section>
  );
}
