import type { Equipement } from "@/lib/domain/paquetage";

export function ListeEquipements({ titre, equipements }: Readonly<{ titre: string; equipements: readonly Equipement[] }>) {
  if (equipements.length === 0) return null;
  return (
    <section aria-label={titre} className="mt-4">
      <h2 className="font-semibold">{titre}</h2>
      <ul className="list-disc pl-6">
        {equipements.map((e) => (
          <li key={e.id}>{e.nom}</li>
        ))}
      </ul>
    </section>
  );
}
