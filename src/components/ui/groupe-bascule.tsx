import { Icone, type NomIcone } from "./icones";

export type OptionBascule<T extends string> = { valeur: T; nom: string; icone?: NomIcone };

/** Contrôle segmenté : un seul choix pressé, en aplat matcha pour se lire au soleil. */
export function GroupeBascule<T extends string>({
  libelle,
  options,
  valeur,
  surChoix,
}: Readonly<{ libelle: string; options: readonly OptionBascule<T>[]; valeur: T; surChoix: (v: T) => void }>) {
  return (
    <div role="group" aria-label={libelle} className="inline-flex flex-wrap gap-1 rounded-xl bg-creux p-1">
      {options.map((o) => (
        <button
          key={o.valeur}
          type="button"
          aria-pressed={o.valeur === valeur}
          onClick={() => surChoix(o.valeur)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-transparent px-4 text-base font-medium text-encre-2 hover:bg-surface hover:text-encre aria-pressed:bg-matcha-800 aria-pressed:text-sur-accent"
        >
          {o.icone && <Icone nom={o.icone} />}
          {o.nom}
        </button>
      ))}
    </div>
  );
}
