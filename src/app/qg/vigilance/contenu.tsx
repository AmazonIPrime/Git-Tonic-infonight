import { connection } from "next/server";
import { listerTests } from "@/lib/data/qg";
import type { TestEnregistre } from "@/lib/domain/qg";
import { TestVigilance } from "./test-vigilance";

/** Nombre de tests précédents lus pour la moyenne et la courbe (la série du contrat en garde 20). */
export const TESTS_LUS = 20;

/** Lecture de la base (dynamique) : les derniers tests de l'explorateur, référence de sa moyenne. */
export async function ContenuVigilance() {
  await connection();
  const precedents: TestEnregistre[] = listerTests(TESTS_LUS).map(({ date, tempsMedianMs, fauxDeparts, niveau }) => ({ date, tempsMedianMs, fauxDeparts, niveau }));
  return <TestVigilance precedents={precedents} />;
}
