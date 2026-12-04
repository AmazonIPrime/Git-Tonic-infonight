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
  type TestEnregistre,
} from "@/lib/domain/qg";
import { tendanceVigilance } from "@/lib/domain/qg-etat";
import { BadgeNiveau } from "@/components/ui/badge-niveau";
import { Boite } from "@/components/ui/boite";
import { Bouton } from "@/components/ui/bouton";
import { cx } from "@/components/ui/classes";
import { envoyerTestVigilance } from "../actions";
import { MiniGraphique } from "../tableau/mini-graphique";
import { NIVEAUX_VIGILANCE, texteEcart } from "../tableau/textes";

type Phase = "repos" | "attente" | "signal" | "fini";

function tirerDelai(): number {
  return delaiAleatoire(crypto.getRandomValues(new Uint32Array(1))[0]);
}

/** Tendance avec le nouveau test (tendanceVigilance remet la série dans l'ordre chronologique). */
function tendanceAvec(precedents: readonly TestEnregistre[], nouveau: TestEnregistre | null) {
  return tendanceVigilance(nouveau ? [...precedents, nouveau] : precedents);
}

function Resultat({ temps, fauxDeparts, precedents, date }: Readonly<{ temps: number[]; fauxDeparts: number; precedents: readonly TestEnregistre[]; date: string }>) {
  const resultat = validerTest(temps, fauxDeparts);
  if (!resultat) return null;
  const tendance = tendanceAvec(precedents, { ...resultat, date });
  const ecart = texteEcart(tendance, "ta");
  return (
    <div className="flex flex-col gap-2">
      <p className="flex flex-wrap items-center gap-2 text-xl font-semibold">
        Temps médian {resultat.tempsMedianMs} ms, {fauxDeparts} faux départ(s) : vigilance {LIBELLES_NIVEAU[resultat.niveau]}.
        <BadgeNiveau niveau={NIVEAUX_VIGILANCE[resultat.niveau]}>{LIBELLES_NIVEAU[resultat.niveau]}</BadgeNiveau>
      </p>
      <p className="text-encre-2">{ecart ? `${ecart}.` : "Ta moyenne personnelle apparaîtra après 4 tests."}</p>
      <MiniGraphique tendance={tendance} />
    </div>
  );
}

function Historique({ precedents }: Readonly<{ precedents: readonly TestEnregistre[] }>) {
  const tendance = tendanceAvec(precedents, null);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-encre-2">
        {precedents.length === 0 ? "Premier test : il servira de référence pour les suivants." : `Tests déjà passés : ${precedents.length}.`}
      </p>
      {precedents.length > 0 && <MiniGraphique tendance={tendance} />}
    </div>
  );
}

/**
 * Test de temps de réaction : la grande zone passe au vert après une attente aléatoire, on la touche (ou Espace, Entrée)
 * le plus vite possible. Mesure par performance.now(). Le résultat est comparé à la moyenne de l'explorateur lui-même :
 * les tests précédents sont figés au départ du test (le rafraîchissement après l'envoi ne compte pas le nouveau deux fois).
 */
export function TestVigilance({ precedents = [] }: Readonly<{ precedents?: readonly TestEnregistre[] }>) {
  const [phase, setPhase] = useState<Phase>("repos");
  const [temps, setTemps] = useState<number[]>([]);
  const [fauxDeparts, setFauxDeparts] = useState(0);
  const [message, setMessage] = useState("");
  const [base, setBase] = useState<readonly TestEnregistre[]>(precedents);
  const [finLe, setFinLe] = useState("");
  const [envoiEnCours, demarrerEnvoi] = useTransition();
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined);
  const debutSignal = useRef(0);
  const dernierGeste = useRef(Number.NEGATIVE_INFINITY);
  const boutonEssai = useRef<HTMLButtonElement>(null);
  const consigne = useId();

  const essaiEnCours = phase === "attente" || phase === "signal";

  useEffect(() => () => clearTimeout(minuteur.current), []);

  // Au clavier, le bouton « Commencer » disparaît : le focus passe à la zone de l'essai.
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
    setBase(precedents);
    setTemps([]);
    setFauxDeparts(0);
    setMessage("");
    attendreSignal();
  }

  function envoyer(mesures: number[]) {
    setPhase("fini");
    setFinLe(new Date().toISOString());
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
      setMessage("Trop tôt : faux départ. Attends que la zone devienne verte.");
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
    <section aria-label="Test de vigilance" className="flex flex-col gap-4">
      {essaiEnCours ? (
        <>
          <p id={consigne} className="flex items-baseline justify-between gap-3">
            <span>Touche la zone, ou appuie sur Espace ou Entrée, dès qu&apos;elle devient verte.</span>
            <span className="shrink-0 text-lg font-semibold tabular-nums">
              Essai {temps.length + 1} / {NB_ESSAIS}
            </span>
          </p>
          <button
            ref={boutonEssai}
            type="button"
            onPointerDown={reagir}
            onKeyDown={surTouche}
            aria-label={signal ? "TOUCHE ! Appuie maintenant" : "Attends… le signal va venir"}
            aria-describedby={consigne}
            className={cx(
              "min-h-[60vh] w-full touch-manipulation rounded-2xl border px-4 text-4xl font-bold text-white select-none",
              signal ? "border-transparent bg-green-600" : "border-ligne bg-neutral-500",
            )}
          >
            {signal ? "TOUCHE !" : "Attends…"}
          </button>
        </>
      ) : (
        <Boite className="flex flex-col gap-4">
          {phase === "fini" ? (
            <Resultat temps={temps} fauxDeparts={fauxDeparts} precedents={base} date={finLe} />
          ) : (
            <>
              <p className="text-lg">
                {NB_ESSAIS} essais : touche la zone dès qu&apos;elle passe au vert. Quelques secondes suffisent.
              </p>
              <Historique precedents={precedents} />
            </>
          )}
          <Bouton variante="primaire" taille="lg" pleineLargeur onClick={commencer} disabled={envoiEnCours}>
            {phase === "fini" ? "Refaire le test" : "Commencer le test"}
          </Bouton>
        </Boite>
      )}
      <p role="status" className="text-encre-2">
        {envoiEnCours ? "Envoi au QG…" : message}
      </p>
    </section>
  );
}
