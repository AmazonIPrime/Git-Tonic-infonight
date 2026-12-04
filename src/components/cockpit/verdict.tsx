import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import { NIVEAUX, type Niveau } from "@/components/ui/niveaux";
import type { NiveauVerdict, Verdict } from "@/lib/domain/cockpit-synthese";

/** Habillage du kit pour chaque verdict : danger plein (abri, report), prudence, ok, info quand on ne peut pas conclure. */
const NIVEAU_UI: Record<NiveauVerdict, Niveau> = { abri: "danger", reporter: "danger", prudence: "prudence", partir: "ok", inconnu: "info" };

/** Réponse en tête du cockpit : une décision en gros, une phrase pour dire pourquoi. */
export function VerdictCockpit({ verdict }: Readonly<{ verdict: Verdict }>) {
  const niveau = NIVEAU_UI[verdict.niveau];
  const style = NIVEAUX[niveau];
  return (
    <section
      aria-labelledby="verdict-titre"
      role={niveau === "danger" ? "alert" : "status"}
      data-verdict={verdict.niveau}
      className={cx("grid grid-cols-[auto_1fr] items-start gap-4 rounded-2xl p-5 md:p-6", style.alerte)}
    >
      <Icone nom={style.icone} taille={32} className={cx("mt-1", style.iconeClasse)} />
      <div>
        <h2 id="verdict-titre" className={cx("text-2xl leading-tight font-semibold tracking-[-0.02em] md:text-3xl", style.titre)}>
          {verdict.titre}
        </h2>
        <p className="mt-1.5 text-lg">{verdict.raison}</p>
      </div>
    </section>
  );
}
