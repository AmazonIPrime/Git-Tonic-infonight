import { connection } from "next/server";
import { listerExecutions, listerProtocoles, lireProtocole } from "@/lib/data/protocoles";
import { lireIdentifiant, messageErreurExecution } from "@/lib/domain/protocoles";
import { DetailProtocole } from "./detail";
import { FormulaireProtocole } from "./formulaire";
import { ListeProtocoles, ProtocolesArchives } from "./liste";

/** Liste et création ; introuvable : le protocole demandé dans l'URL n'existe plus. */
function VueListe({ introuvable }: Readonly<{ introuvable: boolean }>) {
  const protocoles = listerProtocoles();
  return (
    <>
      {introuvable && <p role="alert">Ce protocole n&apos;existe plus.</p>}
      <ListeProtocoles protocoles={protocoles.filter((p) => !p.archive)} maintenant={new Date()} />
      {/* Une création réussie change la clé : le formulaire repart vide, sans le refus précédent. */}
      <FormulaireProtocole key={protocoles.length} />
      <ProtocolesArchives protocoles={protocoles.filter((p) => p.archive)} />
    </>
  );
}

export async function ContenuProtocoles({ searchParams }: Readonly<{ searchParams: PageProps<"/protocoles">["searchParams"] }>) {
  await connection();
  const { protocole: choisi, erreur } = await searchParams;
  const id = lireIdentifiant(choisi);
  const protocole = id === null ? null : lireProtocole(id);
  return (
    <div className="mt-4 flex max-w-md flex-col gap-8">
      {protocole ? (
        <DetailProtocole protocole={protocole} executions={listerExecutions(protocole.id)} erreur={messageErreurExecution(erreur)} />
      ) : (
        <VueListe introuvable={id !== null} />
      )}
    </div>
  );
}
