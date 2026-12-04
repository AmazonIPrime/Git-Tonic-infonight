"use client";

import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Alerte } from "@/components/ui/alerte";
import { Bouton } from "@/components/ui/bouton";
import { cx } from "@/components/ui/classes";
import { Icone } from "@/components/ui/icones";
import type { Lieu } from "@/lib/data/trajet";
import type { ResultatRecherche } from "@/lib/domain/itineraire";
import type { PointGps } from "@/lib/domain/trajet";
import { lireResultatsRecherche, MA_POSITION, urlRecherche, type Etape } from "./etapes";

/** Attente après la dernière frappe avant d'interroger le serveur. */
export const ATTENTE_RECHERCHE_MS = 300;
/** Sous 3 caractères, on ne cherche pas (le serveur répond vide de toute façon). */
export const MIN_CARACTERES = 3;

type EtatRecherche = "repos" | "chargement" | "erreur";

/** Option proposée sous le champ : 44 px minimum, nom puis précision. */
function Option({ nom, detail, icone, desactive, surChoix }: Readonly<{ nom: string; detail?: string; icone: "localiser" | "repere" | "trace"; desactive?: boolean; surChoix: () => void }>) {
  return (
    <li>
      <button
        type="button"
        disabled={desactive}
        onClick={surChoix}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-creux disabled:opacity-45 disabled:hover:bg-transparent"
      >
        <Icone nom={icone} className="text-encre-3" />
        <span className="min-w-0">
          <span className="block truncate font-medium text-encre">{nom}</span>
          {detail && <span className="block truncate text-sm text-encre-3">{detail}</span>}
        </span>
      </button>
    </li>
  );
}

/** Suggestions d'adresses du serveur (Photon), anti-rebond de 300 ms, requête périmée annulée. */
function useSuggestions(q: string, presCle: string) {
  const [resultats, setResultats] = useState<{ q: string; liste: ResultatRecherche[] } | null>(null);
  const [etat, setEtat] = useState<EtatRecherche>("repos");
  useEffect(() => {
    if (q.length < MIN_CARACTERES) return;
    const controleur = new AbortController();
    const [lat, lon] = presCle ? presCle.split(",").map(Number) : [];
    const pres = presCle ? { lat, lon } : null;
    const minuterie = setTimeout(async () => {
      setEtat("chargement");
      try {
        const reponse = await fetch(urlRecherche(q, pres), { signal: controleur.signal });
        if (!reponse.ok) throw new Error(`recherche ${reponse.status}`);
        setResultats({ q, liste: lireResultatsRecherche(await reponse.json()) });
        setEtat("repos");
      } catch {
        if (!controleur.signal.aborted) setEtat("erreur");
      }
    }, ATTENTE_RECHERCHE_MS);
    return () => {
      clearTimeout(minuterie);
      controleur.abort();
    };
  }, [q, presCle]);
  // Seuls les résultats de la saisie courante comptent.
  return { liste: resultats?.q === q ? resultats.liste : null, etat };
}

export type ProprietesChampEtape = {
  libelle: string;
  etape: Etape | null;
  surEtape: (e: Etape) => void;
  /** Choix rapides montrés tant qu'on n'a rien tapé (ma position, lieux enregistrés). */
  rapides: readonly { etape: Etape; detail: string; desactive?: boolean }[];
  /** Position GPS : classe les adresses proches en premier. */
  pres: PointGps | null;
  surChoisirSurCarte: () => void;
  focusAuMontage?: boolean;
};

/** Champ d'étape : texte en 16 px (pas de zoom iOS), suggestions sous le champ, choix rapides, choix sur la carte. */
export function ChampEtape({ libelle, etape, surEtape, rapides, pres, surChoisirSurCarte, focusAuMontage }: Readonly<ProprietesChampEtape>) {
  const id = useId();
  const [texte, setTexte] = useState<string | null>(null);
  const q = (texte ?? "").trim();
  const presCle = pres ? `${pres.lat.toFixed(2)},${pres.lon.toFixed(2)}` : "";
  const { liste, etat } = useSuggestions(q, presCle);
  const enSaisie = texte !== null;

  function choisir(e: Etape) {
    surEtape(e);
    setTexte(null);
  }

  /** Échap annule la saisie en cours ; sans saisie, il remonte au panneau (qui se ferme). */
  function clavier(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Escape" || texte === null) return;
    e.stopPropagation();
    setTexte(null);
  }

  const cherche = q.length >= MIN_CARACTERES;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block px-1 text-sm font-medium text-encre-2">
        {libelle}
      </label>
      <div className="relative">
        <Icone nom="recherche" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-encre-3" />
        <input
          id={id}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          // Le panneau ne s'ouvre que sur demande (« Où aller ? ») : le curseur va directement à l'arrivée.
          autoFocus={focusAuMontage}
          value={texte ?? etape?.nom ?? ""}
          placeholder={etape?.nom ?? "Adresse, ville, lieu…"}
          onFocus={() => setTexte((t) => t ?? "")}
          onChange={(e) => setTexte(e.target.value)}
          onKeyDown={clavier}
          className="block h-12 w-full rounded-xl border border-ligne-forte bg-surface pr-3 pl-11 text-base text-encre placeholder:text-encre-3 focus-visible:border-accent-700"
        />
      </div>
      {enSaisie && (
        <div className="rounded-2xl border border-ligne bg-surface p-1 shadow-sm">
          {!cherche && (
            <ul aria-label={`Choix rapides : ${libelle.toLowerCase()}`}>
              {rapides.map((r) => (
                <Option
                  key={`${r.etape.genre}-${r.etape.nom}`}
                  nom={r.etape.nom}
                  detail={r.detail}
                  icone={r.etape.genre === "position" ? "localiser" : "repere"}
                  desactive={r.desactive}
                  surChoix={() => choisir(r.etape)}
                />
              ))}
              <Option
                nom="Choisir sur la carte"
                detail="Touche l'endroit voulu"
                icone="trace"
                surChoix={() => {
                  setTexte(null);
                  surChoisirSurCarte();
                }}
              />
            </ul>
          )}
          {cherche && (
            <>
              <p role="status" className={cx("px-3 py-2 text-sm text-encre-3", liste && liste.length > 0 && "sr-only")}>
                {etat === "erreur" && "Recherche indisponible pour le moment."}
                {etat !== "erreur" && liste === null && "Recherche…"}
                {etat !== "erreur" && liste?.length === 0 && "Aucun résultat."}
                {etat !== "erreur" && liste && liste.length > 0 && `${liste.length} suggestion${liste.length > 1 ? "s" : ""}`}
              </p>
              {liste && liste.length > 0 && (
                <ul aria-label={`Suggestions : ${libelle.toLowerCase()}`}>
                  {liste.map((r) => (
                    <Option
                      key={`${r.lat},${r.lon},${r.nom}`}
                      nom={r.nom}
                      detail={r.detail}
                      icone="repere"
                      surChoix={() => choisir({ nom: r.nom, point: { lat: r.lat, lon: r.lon }, genre: "adresse", detail: r.detail })}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export type ProprietesRecherche = {
  depart: Etape;
  arrivee: Etape | null;
  surDepart: (e: Etape) => void;
  surArrivee: (e: Etape) => void;
  lieux: readonly Lieu[];
  position: PointGps | null;
  /** Message du GPS (refus, absence, http) : « Ma position » est alors indisponible. */
  erreurGps: string | null;
  surChoisirSurCarte: (champ: "depart" | "arrivee") => void;
  surCalculer: () => void;
  calculEnCours: boolean;
  erreur: string | null;
  surFermer: () => void;
  /** Contenu posé entre le départ et l'arrivée (les étapes de passage). */
  entre?: ReactNode;
};

/** Lieux enregistrés en choix rapides d'un champ (arrivée, étape). */
export function choixLieux(lieux: readonly Lieu[]): ProprietesChampEtape["rapides"] {
  return lieux.map((l) => ({ etape: { nom: l.nom, point: { lat: l.lat, lon: l.lon }, genre: "lieu" as const }, detail: "Lieu enregistré" }));
}

/**
 * Panneau posé en haut de la carte, sous la barre de l'appli (le clavier ne le cache pas) : bouton retour, titre,
 * contenu. Échap le ferme. Sert à la recherche d'itinéraire et à l'ajout d'une étape en route.
 */
export function PanneauHaut({ titre, libelleFermer, surFermer, children }: Readonly<{ titre: string; libelleFermer: string; surFermer: () => void; children: ReactNode }>) {
  return (
    <section
      aria-label={titre}
      data-obstacle-carte=""
      onKeyDown={(e) => {
        if (e.key === "Escape") surFermer();
      }}
      className="fixed inset-x-0 top-(--hauteur-barre) z-50 max-h-[calc(100dvh-var(--hauteur-barre)-1rem)] overflow-y-auto overscroll-contain rounded-b-3xl border-b border-ligne bg-surface pt-3 pr-[max(0.75rem,env(safe-area-inset-right))] pb-4 pl-[max(0.75rem,env(safe-area-inset-left))] text-encre shadow-xl md:inset-x-auto md:left-3 md:top-[calc(var(--hauteur-barre)+0.75rem)] md:w-[26rem] md:rounded-2xl md:border"
    >
      <div className="mb-2 flex items-center gap-2">
        <Bouton variante="discret" taille="icone" aria-label={libelleFermer} onClick={surFermer}>
          <Icone nom="retour" taille={22} />
        </Bouton>
        <h2 className="text-lg font-semibold tracking-[-0.01em]">{titre}</h2>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/** Panneau haut de recherche d'itinéraire : départ, étapes, arrivée, calcul. */
export function PanneauRecherche(p: Readonly<ProprietesRecherche>) {
  const lieux = choixLieux(p.lieux);
  const positionConnue = p.position !== null;
  const departPret = p.depart.genre !== "position" || positionConnue;
  return (
    <PanneauHaut titre="Itinéraire" libelleFermer="Fermer la recherche" surFermer={p.surFermer}>
      <ChampEtape
        libelle="Départ"
        etape={p.depart}
        surEtape={p.surDepart}
        pres={p.position}
        surChoisirSurCarte={() => p.surChoisirSurCarte("depart")}
        rapides={[{ etape: MA_POSITION, detail: positionConnue ? "Position GPS" : (p.erreurGps ?? "En attente du GPS"), desactive: !positionConnue }, ...lieux]}
      />
      {p.entre}
      <ChampEtape
        libelle="Arrivée"
        etape={p.arrivee}
        surEtape={p.surArrivee}
        pres={p.position}
        surChoisirSurCarte={() => p.surChoisirSurCarte("arrivee")}
        rapides={lieux}
        focusAuMontage={p.arrivee === null}
      />
      {!departPret && <p className="px-1 text-sm text-prudence-texte">Position GPS inconnue : choisis un départ.</p>}
      {p.erreur && <Alerte niveau="prudence">{p.erreur}</Alerte>}
      <Bouton
        variante="primaire"
        taille="lg"
        pleineLargeur
        disabled={!p.arrivee || !departPret || p.calculEnCours}
        aria-busy={p.calculEnCours || undefined}
        onClick={p.surCalculer}
      >
        {p.calculEnCours ? "Calcul…" : "Calculer l'itinéraire"}
      </Bouton>
    </PanneauHaut>
  );
}
