import Link from "next/link";
import { CHANTIERS } from "@/components/navigation";

const AXES = [
  {
    titre: "Cockpit numérique portable",
    description: "Position, itinéraire, météo en temps réel et prévisionnelle, alertes (orage, serpent...).",
    routes: ["/cockpit", "/sante"],
  },
  {
    titre: "Check-list, planification, suivi",
    description: "Protocoles, maintenance, et paquetage de sortie vérifié avant de quitter le camp.",
    routes: ["/protocoles", "/sortie", "/trajet"],
  },
  {
    titre: "Télé-assistance vie",
    description: "Vigilance et activité de l'explorateur suivies automatiquement, remontées au QG.",
    routes: ["/qg"],
  },
] as const;

export default function PageAccueil() {
  return (
    <div>
      <h1 className="text-2xl font-bold">Assistance numérique de l&apos;explorateur</h1>
      <p className="mt-2">Seul dans le Namib : garder toute sa concentration sur la mission, même épuisé.</p>
      <ul className="mt-6 space-y-4">
        {AXES.map((axe) => (
          <li key={axe.titre}>
            <h2 className="font-semibold">{axe.titre}</h2>
            <p>{axe.description}</p>
            <ul className="flex gap-4">
              {CHANTIERS.filter((c) => (axe.routes as readonly string[]).includes(c.href)).map((c) => (
                <li key={c.href}>
                  <Link href={c.href} className="underline">
                    {c.titre}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
