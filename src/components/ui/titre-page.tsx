import type { ReactNode } from "react";

/** En-tête de page : h1 en Fraunces demi-gras (aligné sur les chantiers), chapô et actions. */
export function TitrePage({ titre, sousTitre, actions }: Readonly<{ titre: string; sousTitre?: string; actions?: ReactNode }>) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold md:text-3xl">{titre}</h1>
        {sousTitre && <p className="mt-1.5 max-w-[60ch] text-encre-2">{sousTitre}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
