import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("manifeste PWA", () => {
  const m = manifest();

  it("décrit une appli installable en plein écran, en français, au format portrait", () => {
    expect(m).toMatchObject({
      name: "Assistant explorateur",
      short_name: "Explorateur",
      lang: "fr",
      start_url: "/",
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: "#ffffff",
      theme_color: "#171717",
    });
    expect(m.description).toContain("Namib");
  });

  it("référence les icônes 192 et 512, en usage normal et maskable", () => {
    expect(m.icons).toEqual([
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ]);
  });
});
