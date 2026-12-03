import { connection } from "next/server";
import { listerExecutions, listerProtocoles, lireProtocole } from "@/lib/data/protocoles";
import { lireIdentifiant, messageErreurSaisie } from "@/lib/domain/protocoles";
import { DetailProtocole } from "./detail";
import { FormulaireProtocole, ListeProtocoles } from "./liste";

export async function ContenuProtocoles({ searchParams }: Readonly<{ searchParams: PageProps<"/protocoles">["searchParams"] }>) {
  await connection();
  const { protocole: choisi, erreur } = await searchParams;
  const id = lireIdentifiant(choisi);
  const protocole = id === null ? null : lireProtocole(id);
  return (
    <div className="mt-4 flex max-w-md flex-col gap-8">
      {protocole ? (
        <DetailProtocole protocole={protocole} executions={listerExecutions(protocole.id)} erreur={erreur === "execution"} />
      ) : (
        <>
          {id !== null && <p role="alert">Ce protocole n&apos;existe plus.</p>}
          <ListeProtocoles protocoles={listerProtocoles()} maintenant={new Date()} />
          <FormulaireProtocole erreur={messageErreurSaisie(erreur)} />
        </>
      )}
    </div>
  );
}
