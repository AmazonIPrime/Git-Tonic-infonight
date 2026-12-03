"use client";

import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent } from "react";
import {
  FAUX_DEPARTS_MAX,
  LIBELLES_NIVEAU,
  NB_ESSAIS,
  TOUCHES_REACTION,
  delaiAleatoire,
  memeGeste,
  validerTest,
} from "@/lib/domain/qg";
import { envoyerTestVigilance } from "./actions";

type Phase = "repos" | "attente" | "signal" | "fini";

const GROS_BOUTON = "w-full rounded border-4 px-4 py-6 text-2xl font-bold";

function tirerDelai(): number {
  return delaiAleatoire(crypto.getRandomValues(new Uint32Array(1))[0]);
}

function Resultat({ temps, fauxDeparts }: Readonly<{ temps: number[]; fauxDeparts: number }>) {
  const resultat = validerTest(temps, fauxDeparts);
  if (!resultat) return null;
  return (
    <p className="text-xl font-bold">
      Temps médian {resultat.tempsMedianMs} ms, {fauxDeparts} faux départ(s) : vigilance {LIBELLES_NIVEAU[resultat.niveau]}.
    </p>
  );
}

/**
 * Test de temps de réaction : le grand bouton s'allume après une attente aléatoire, on le touche
 * (ou on appuie sur Espace ou Entrée) le plus vite possible. Mesure par performance.now() dans les deux cas.
 */
export function TestVigilance() {
  const [phase, setPhase] = useState<Phase>("repos");
  const [temps, setTemps] = useState<number[]>([]);
  const [fauxDeparts, setFauxDeparts] = useState(0);
  const [message, setMessage] = useState("");
  const [envoiEnCours, demarrerEnvoi] = useTransition();
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined);
  const debutSignal = useRef(0);
  const dernierGeste = useRef(Number.NEGATIVE_INFINITY);
  const boutonEssai = useRef<HTMLButtonElement>(null);
  const consigne = useId();

  const essaiEnCours = phase === "attente" || phase === "signal";

  useEffect(() => () => clearTimeout(minuteur.current), []);

  // Au clavier, le bouton « Commencer » disparaît : le focus passe au bouton de l'essai.
  useEffect(() => {
    if (essaiEnCours) boutonEssai.current?.focus();
  }, [essaiEnCours]);

  // Appli en arrière-plan pendant un essai : la mesure serait faussée, on annule le test.
  useEffect(() => {
    if (!essaiEnCours) return;
    function surVisibilite() {
      if (document.visibilityState !== "hidden") return;
      clearTimeout(minuteur.current);
      setPhase("repos");
      setMessage("Test annulé : l'appli est passée en arrière-plan. Recommence quand tu es prêt.");
    }
    document.addEventListener("visibilitychange", surVisibilite);
    return () => document.removeEventListener("visibilitychange", surVisibilite);
  }, [essaiEnCours]);

  function attendreSignal() {
    setPhase("attente");
    minuteur.current = setTimeout(() => {
      debutSignal.current = performance.now();
      setPhase("signal");
      if ("vibrate" in navigator) navigator.vibrate(200);
    }, tirerDelai());
  }

  function commencer() {
    setTemps([]);
    setFauxDeparts(0);
    setMessage("");
    attendreSignal();
  }

  function envoyer(mesures: number[]) {
    setPhase("fini");
    demarrerEnvoi(async () => {
      try {
        const accepte = await envoyerTestVigilance(mesures, fauxDeparts);
        setMessage(accepte ? "Résultat envoyé au QG." : "Résultat refusé : refais le test.");
      } catch {
        setMessage("Envoi au QG impossible : refais le test quand le réseau revient.");
      }
    });
  }

  function reagir() {
    const maintenant = performance.now();
    if (memeGeste(dernierGeste.current, maintenant)) return;
    dernierGeste.current = maintenant;
    if (phase === "attente") {
      clearTimeout(minuteur.current);
      setFauxDeparts(Math.min(fauxDeparts + 1, FAUX_DEPARTS_MAX));
      setMessage("Trop tôt : faux départ. Attends que le bouton devienne vert.");
      attendreSignal();
      return;
    }
    const mesures = [...temps, Math.round(maintenant - debutSignal.current)];
    setTemps(mesures);
    setMessage("");
    if (mesures.length < NB_ESSAIS) attendreSignal();
    else envoyer(mesures);
  }

  function surTouche(evenement: KeyboardEvent<HTMLButtonElement>) {
    if (!TOUCHES_REACTION.includes(evenement.key)) return;
    evenement.preventDefault();
    if (!evenement.repeat) reagir();
  }

  const signal = phase === "signal";
  return (
    <section aria-label="Test de vigilance" className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Test de vigilance</h2>
      {essaiEnCours ? (
        <>
          <p id={consigne}>
            Essai {temps.length + 1} / {NB_ESSAIS}. Touche le bouton, ou appuie sur Espace ou Entrée, dès qu&apos;il devient
            vert.
          </p>
          <button
            ref={boutonEssai}
            type="button"
            onPointerDown={reagir}
            onKeyDown={surTouche}
            aria-label={signal ? "TOUCHE ! Appuie maintenant" : "Attends… le signal va venir"}
            aria-describedby={consigne}
            className={`h-64 ${GROS_BOUTON} ${signal ? "bg-green-600 text-white" : "bg-neutral-500 text-white"}`}
          >
            {signal ? "TOUCHE !" : "Attends…"}
          </button>
        </>
      ) : (
        <button type="button" onClick={commencer} disabled={envoiEnCours} className={GROS_BOUTON}>
          {phase === "fini" ? "Refaire le test" : "Commencer le test"}
        </button>
      )}
      {phase === "fini" && <Resultat temps={temps} fauxDeparts={fauxDeparts} />}
      <p role="status">{envoiEnCours ? "Envoi au QG…" : message}</p>
    </section>
  );
}
