import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChampPouls, PoulsCamera } from "./pouls-camera";

/** Faux matériel du téléphone, uniquement pour les tests : caméra, flash, image, horloge et boucle d'images. */
type Camera = { torche?: boolean; flashEnPanne?: boolean; rouge?: (t: number) => number };

let horloge = 0;
let images: FrameRequestCallback[] = [];
const pistes = { stop: vi.fn(), applyConstraints: vi.fn() };

function piste({ torche = true, flashEnPanne = false }: Camera) {
  pistes.applyConstraints.mockImplementation(() => (flashEnPanne ? Promise.reject(new Error("flash")) : Promise.resolve()));
  return { stop: pistes.stop, applyConstraints: pistes.applyConstraints, getCapabilities: () => (torche ? { torch: true } : {}) };
}

function brancherCamera(getUserMedia: () => Promise<unknown>) {
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: vi.fn(getUserMedia) }, configurable: true });
  return navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;
}

function camera(options: Camera = {}) {
  const p = piste(options);
  const flux = { getTracks: () => [p, p], getVideoTracks: () => [p] };
  const rouge = options.rouge ?? ((t: number) => 200 + 3 * Math.sin((2 * Math.PI * 72 * t) / 60_000));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: vi.fn(),
    // Un seul pixel suffit : le composant fait la moyenne de ce que renvoie l'image.
    getImageData: () => ({ data: new Uint8ClampedArray([rouge(horloge), 40, 20, 255]) }),
  } as unknown as ImageBitmapRenderingContext);
  return brancherCamera(() => Promise.resolve(flux));
}

/** Fait passer le temps image par image (environ 30 par seconde). */
async function avancer(ms: number) {
  await act(async () => {
    for (const fin = horloge + ms; horloge < fin; ) {
      horloge += 1000 / 30;
      const enAttente = images;
      images = [];
      for (const lire of enAttente) lire(horloge);
    }
  });
}

async function lancer() {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /Mesurer mon pouls|Réessayer/ })));
}

beforeEach(() => {
  horloge = 0;
  images = [];
  pistes.stop.mockClear();
  vi.spyOn(performance, "now").mockImplementation(() => horloge);
  vi.stubGlobal("requestAnimationFrame", (lire: FrameRequestCallback) => images.push(lire));
  vi.stubGlobal("cancelAnimationFrame", vi.fn(() => (images = [])));
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "mediaDevices");
});

describe("mesure du pouls par la caméra", () => {
  it("mesure le pouls flash allumé, coupe la caméra et préremplit le champ", async () => {
    const getUserMedia = camera();
    render(<ChampPouls />);
    await lancer();
    expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: "environment" }, audio: false });
    expect(pistes.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] });
    expect(screen.getByText("20 s")).toBeInTheDocument();
    expect(screen.getByText(/Pose le bout du doigt sur la caméra et le flash/)).toBeInTheDocument();
    await avancer(5000);
    expect(screen.getByText("15 s")).toBeInTheDocument();
    await avancer(16_000);
    expect(screen.getByRole("status")).toHaveTextContent("72 bpm, mesure de bonne qualité");
    expect(pistes.stop).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText(/Fréquence cardiaque/)).toHaveValue(72);
    expect(document.querySelector('input[name="sourcePouls"]')).toHaveValue("camera");
    expect(screen.getByText("Valeur mesurée par la caméra.")).toBeInTheDocument();
  });

  it("repasse en saisie quand l'explorateur corrige la valeur ou vide le formulaire", async () => {
    camera();
    render(
      <form>
        <ChampPouls />
      </form>,
    );
    await lancer();
    await avancer(21_000);
    fireEvent.input(screen.getByLabelText(/Fréquence cardiaque/), { target: { value: "75" } });
    expect(document.querySelector('input[name="sourcePouls"]')).toHaveValue("saisie");
    await lancer();
    await avancer(21_000);
    expect(document.querySelector('input[name="sourcePouls"]')).toHaveValue("camera");
    fireEvent.reset(document.querySelector("form")!);
    expect(document.querySelector('input[name="sourcePouls"]')).toHaveValue("saisie");
  });

  it("demande une lumière sans flash et donne la raison d'un échec, sans valeur", async () => {
    camera({ torche: false, rouge: () => 20 });
    const onMesure = vi.fn();
    render(<PoulsCamera onMesure={onMesure} />);
    await lancer();
    expect(pistes.applyConstraints).not.toHaveBeenCalled();
    expect(screen.getByText(/mets-toi face à une lumière/)).toBeInTheDocument();
    await avancer(21_000);
    expect(screen.getByRole("alert")).toHaveTextContent("Doigt absent");
    expect(onMesure).not.toHaveBeenCalled();
    expect(pistes.stop).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Réessayer la mesure par la caméra" })).toBeInTheDocument();
  });

  it("continue sans flash si la piste refuse de l'allumer", async () => {
    camera({ flashEnPanne: true });
    render(<PoulsCamera onMesure={vi.fn()} />);
    await lancer();
    expect(screen.getByText(/Flash indisponible/)).toBeInTheDocument();
  });

  it("attend la première image avant de compter", async () => {
    camera();
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(0);
    render(<PoulsCamera onMesure={vi.fn()} />);
    await lancer();
    await avancer(25_000);
    expect(screen.getByText("20 s")).toBeInTheDocument();
  });

  it("coupe la caméra sur « Annuler » et au démontage", async () => {
    camera();
    const { unmount } = render(<PoulsCamera onMesure={vi.fn()} />);
    await lancer();
    await avancer(2000);
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(pistes.stop).toHaveBeenCalledTimes(2);
    expect(cancelAnimationFrame).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Mesurer mon pouls/ })).toBeInTheDocument();
    await lancer();
    unmount();
    expect(pistes.stop).toHaveBeenCalledTimes(4);
  });

  it("coupe une caméra arrivée après l'annulation", async () => {
    const ouverture = Promise.withResolvers<unknown>();
    const p = piste({});
    brancherCamera(() => ouverture.promise);
    render(<PoulsCamera onMesure={vi.fn()} />);
    await lancer();
    expect(screen.getByText("Ouverture de la caméra…")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    await act(async () => ouverture.resolve({ getTracks: () => [p], getVideoTracks: () => [p] }));
    expect(pistes.stop).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("caméra indisponible : la saisie manuelle reste possible", () => {
  it("explique l'absence d'accès à la caméra", async () => {
    render(<ChampPouls />);
    await lancer();
    expect(screen.getByRole("alert")).toHaveTextContent("ne donne pas accès à la caméra");
    expect(screen.getByLabelText(/Fréquence cardiaque/)).toBeEnabled();
  });

  it.each([
    ["NotAllowedError", "Accès à la caméra refusé"],
    ["NotFoundError", "Caméra indisponible"],
  ])("explique une erreur %s", async (nom, message) => {
    brancherCamera(() => Promise.reject(new DOMException("refus", nom)));
    render(<PoulsCamera onMesure={vi.fn()} />);
    await lancer();
    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });

  it("signale une image illisible et coupe la caméra", async () => {
    camera();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    render(<PoulsCamera onMesure={vi.fn()} />);
    await lancer();
    expect(screen.getByRole("alert")).toHaveTextContent("Lecture de l'image impossible");
    expect(pistes.stop).toHaveBeenCalled();
  });
});
