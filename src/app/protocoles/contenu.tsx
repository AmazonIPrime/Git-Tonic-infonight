import { connection } from "next/server";
import { listerProtocoles } from "@/lib/data/protocoles";
import { FormulaireProtocole, ListeProtocoles } from "./liste";

export async function ContenuProtocoles({ searchParams }: Readonly<{ searchParams: PageProps<"/protocoles">["searchParams"] }>) {
  await connection();
  const { erreur } = await searchParams;
  return (
    <div className="mt-4 flex max-w-md flex-col gap-8">
      <ListeProtocoles protocoles={listerProtocoles()} maintenant={new Date()} />
      <FormulaireProtocole erreur={erreur === "saisie"} />
    </div>
  );
}
