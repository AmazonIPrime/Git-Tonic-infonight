"use client";

import { usePathname } from "next/navigation";
import { entreeCourante } from "@/components/navigation";

/** Repère pour quelqu'un d'épuisé : la page où il se trouve, toujours visible dans la barre. */
export function FilAriane() {
  const entree = entreeCourante(usePathname());
  if (entree.href === "/") return null;
  return (
    <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-encre-2">
      <span aria-hidden="true" className="text-ligne-forte">
        /
      </span>
      <span className="truncate">{entree.titre}</span>
    </p>
  );
}
