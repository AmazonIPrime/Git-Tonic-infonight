import { Icone, type NomIcone } from "./icones";

export type OptionBascule<T extends string> = { valeur: T; nom: string; icone?: NomIcone };

/**
 * Contrôle segmenté pleine largeur : une seule rangée de segments égaux (grille à colonnes égales), un seul choix pressé,
 * neutre : piste grise et segment choisi en pastille blanche ombrée (en sombre : graphite plus clair que la piste, filet marqué), jamais de bleu.
 * Dans un groupe étroit (requête de conteneur, panneau latéral compris), l'icône s'efface ; un libellé trop long passe sur deux lignes
 * dans son segment, plutôt que d'empiler les segments.
 */
export function GroupeBascule<T extends string>({
  libelle,
  options,
  valeur,
  surChoix,
}: Readonly<{ libelle: string; options: readonly OptionBascule<T>[]; valeur: T; surChoix: (v: T) => void }>) {
  return (
    <div role="group" aria-label={libelle} className="@container grid w-full auto-cols-fr grid-flow-col gap-1 rounded-xl bg-creux p-1">
      {options.map((o) => (
        <button
          key={o.valeur}
          type="button"
          aria-pressed={o.valeur === valeur}
          onClick={() => surChoix(o.valeur)}
          className="inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg bg-transparent px-2.5 py-1.5 text-center text-base leading-tight font-medium text-encre-2 transition-colors hover:bg-releve hover:text-encre aria-pressed:bg-releve aria-pressed:font-semibold aria-pressed:text-encre aria-pressed:shadow-sm aria-pressed:ring-1 aria-pressed:ring-releve-filet @min-[24rem]:px-3.5"
        >
          {o.icone && <Icone nom={o.icone} className="hidden shrink-0 @min-[24rem]:block" />}
          {o.nom}
        </button>
      ))}
    </div>
  );
}
