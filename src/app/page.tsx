import Link from "next/link";
import { SlotCasino } from "@/defis/ux";

const AXES = [
  {
    titre: "Cockpit numérique portable",
    description: "Position, itinéraire, météo en temps réel et prévisionnelle, alertes (orage, serpent...).",
  },
  {
    titre: "Check-list, planification, suivi",
    description: "Protocoles, maintenance, et paquetage de sortie vérifié avant de quitter le camp.",
    lien: { href: "/sortie", texte: "Préparer une sortie" },
  },
  {
    titre: "Télé-assistance vie",
    description: "Vigilance et activité de l'explorateur suivies automatiquement, remontées au QG.",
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
            {"lien" in axe && (
              <Link href={axe.lien.href} className="underline">
                {axe.lien.texte}
              </Link>
            )}
          </li>
        ))}
      </ul>
      <SlotCasino contexte="accueil" />
    </div>
  );
}
