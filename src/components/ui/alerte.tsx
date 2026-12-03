import type { ReactNode } from "react";
import { cx } from "./classes";
import { Icone } from "./icones";
import { NIVEAUX, type Niveau } from "./niveaux";

/** Encart d'alerte : danger en aplat (blanc sur terracotta, 8,51), prudence en teinte bordée d'ambre. */
export function Alerte({
  niveau,
  titre,
  children,
  role,
  className,
}: Readonly<{ niveau: Niveau; titre?: string; children: ReactNode; role?: "alert" | "status"; className?: string }>) {
  const n = NIVEAUX[niveau];
  return (
    <div role={role ?? n.role} className={cx("grid grid-cols-[auto_1fr] gap-3 rounded-xl p-4 text-base", n.alerte, className)}>
      <Icone nom={n.icone} className={cx("mt-0.5", n.iconeClasse)} />
      <div>
        {titre && <p className={cx("font-semibold", n.titre)}>{titre}</p>}
        <div className={titre ? "mt-0.5" : undefined}>{children}</div>
      </div>
    </div>
  );
}
