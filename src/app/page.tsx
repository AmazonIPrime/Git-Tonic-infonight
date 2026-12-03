import Link from "next/link";
import { CHANTIERS } from "@/components/navigation";
import { classesBouton } from "@/components/ui/bouton";
import { Icone } from "@/components/ui/icones";
import { TuileLien } from "@/components/ui/tuile-lien";

const AXES = [
  {
    id: "cockpit",
    titre: "Cockpit numérique portable",
    description: "Position, itinéraire, météo en temps réel et prévisionnelle, alertes (orage, serpent...).",
    routes: ["/cockpit", "/sante"],
  },
  {
    id: "suivi",
    titre: "Check-list, planification, suivi",
    description: "Protocoles, maintenance, et paquetage de sortie vérifié avant de quitter le camp.",
    routes: ["/protocoles", "/sortie", "/trajet"],
  },
  {
    id: "assistance",
    titre: "Télé-assistance vie",
    description: "Vigilance et activité de l’explorateur suivies automatiquement, remontées au QG.",
    routes: ["/qg"],
  },
] as const;

export default function PageAccueil() {
  return (
    <div className="space-y-12 md:space-y-16">
      <header className="max-w-3xl md:pt-4">
        <p className="text-sm font-medium text-matcha-700">Désert du Namib · mission en solitaire</p>
        <h1 className="mt-3 text-4xl font-medium md:text-5xl">Assistance numérique de l’explorateur</h1>
        <p className="mt-4 max-w-[52ch] text-lg text-encre-2">Seul dans le Namib : garder toute sa concentration sur la mission, même épuisé.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/cockpit" className={classesBouton({ variante: "primaire", taille: "lg" })}>
            Ouvrir le cockpit
            <Icone nom="fleche" />
          </Link>
          <Link href="/trajet" className={classesBouton({ variante: "secondaire", taille: "lg" })}>
            Planifier un trajet
          </Link>
        </div>
      </header>

      <div className="divide-y divide-ligne border-y border-ligne">
        {AXES.map((axe) => {
          const id = `axe-${axe.id}`;
          return (
            <section key={axe.id} aria-labelledby={id} className="grid gap-4 py-8 md:grid-cols-12 md:gap-8 md:py-10">
              <div className="md:col-span-4">
                <h2 id={id} className="text-xl font-semibold">
                  {axe.titre}
                </h2>
                <p className="mt-1.5 text-encre-2">{axe.description}</p>
              </div>
              {/* Première et dernière rangées arrondies comme la liste (rayon moins la bordure) : le contour de focus en suit les coins. */}
              <ul className="divide-y divide-ligne overflow-hidden rounded-2xl border border-ligne bg-surface shadow-sm md:col-span-8 [&>li:first-child>a]:rounded-t-[calc(var(--radius-2xl)-1px)] [&>li:last-child>a]:rounded-b-[calc(var(--radius-2xl)-1px)]">
                {CHANTIERS.filter((c) => (axe.routes as readonly string[]).includes(c.href)).map((c) => (
                  <li key={c.href}>
                    <TuileLien variante="rangee" href={c.href} titre={c.titre} resume={c.resume} icone={c.icone} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
