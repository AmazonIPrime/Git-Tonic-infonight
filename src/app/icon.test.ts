// @vitest-environment node
import { describe, expect, it } from "vitest";
import AppleIcon, { contentType, size } from "./apple-icon";
import Icon, { generateImageMetadata } from "./icon";

/** Lit largeur et hauteur dans l'en-tête IHDR d'un PNG. */
async function dimensionsPng(reponse: Response) {
  const octets = new DataView(await reponse.arrayBuffer());
  expect(octets.getUint32(0)).toBe(0x89504e47); // signature PNG
  return { largeur: octets.getUint32(16), hauteur: octets.getUint32(20) };
}

describe("icônes de l'appli", () => {
  it("déclare une icône PNG par taille du manifeste", () => {
    expect(generateImageMetadata()).toEqual([
      { id: "192", contentType: "image/png", size: { width: 192, height: 192 } },
      { id: "512", contentType: "image/png", size: { width: 512, height: 512 } },
    ]);
  });

  it.each([
    ["192", 192],
    ["512", 512],
    ["inconnue", 512],
  ])("rend l'icône %s en PNG de %i px de côté", async (id, cote) => {
    const reponse = await Icon({ id: Promise.resolve(id) });
    expect(reponse.headers.get("content-type")).toBe("image/png");
    expect(await dimensionsPng(reponse)).toEqual({ largeur: cote, hauteur: cote });
  });

  it("rend l'icône iOS en PNG 180 × 180", async () => {
    expect(contentType).toBe("image/png");
    expect(size).toEqual({ width: 180, height: 180 });
    expect(await dimensionsPng(AppleIcon())).toEqual({ largeur: 180, hauteur: 180 });
  });
});
