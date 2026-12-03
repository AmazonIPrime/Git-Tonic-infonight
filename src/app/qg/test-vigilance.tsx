"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { LIBELLES_NIVEAU, NB_ESSAIS, delaiAleatoire, validerTest } from "@/lib/domain/qg";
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

/** Test de temps de réaction : le grand bouton s'allume après une attente aléatoire, on touche le plus vite possible. */
export function TestVigilance() {
  const [phase, setPhase] = useState<Phase>("repos");
  const [temps, setTemps] = useState<number[]>([]);
  const [fauxDeparts, setFauxDeparts] = useState(0);
  const [message, setMessage] = useState("");
  const [envoiEnCours, demarrerEnvoi] = useTransition();
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined);
  const debutSignal = useRef(0);

  useEffect(() => () => clearTimeout(minuteur.current), []);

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

  function toucher() {
    if (phase === "attente") {
      clearTimeout(minuteur.current);
      setFauxDeparts(fauxDeparts + 1);
      setMessage("Trop tôt : faux départ. Attends que le bouton devienne vert.");
      attendreSignal();
      return;
    }
    const mesures = [...temps, Math.round(performance.now() - debutSignal.current)];
    setTemps(mesures);
    setMessage("");
    if (mesures.length < NB_ESSAIS) attendreSignal();
    else envoyer(mesures);
  }

  const signal = phase === "signal";
  return (
    <section aria-label="Test de vigilance" className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Test de vigilance</h2>
      {phase === "attente" || signal ? (
        <>
          <p>
            Essai {temps.length + 1} / {NB_ESSAIS}. Touche le bouton dès qu&apos;il devient vert.
          </p>
          <button
            type="button"
            onPointerDown={toucher}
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
