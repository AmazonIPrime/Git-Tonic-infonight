import { imageBoussole, TAILLES_ICONE } from "./icone-boussole";

export function generateImageMetadata() {
  return TAILLES_ICONE.map((cote) => ({
    id: String(cote),
    contentType: "image/png",
    size: { width: cote, height: cote },
  }));
}

/** Servie sur `/icon/192` et `/icon/512`. Un identifiant inconnu retombe sur la plus grande taille. */
export default async function Icon({ id }: { id: Promise<string | number> }) {
  const demande = Number(await id);
  const cote = TAILLES_ICONE.find((t) => t === demande) ?? 512;
  return imageBoussole(cote);
}
