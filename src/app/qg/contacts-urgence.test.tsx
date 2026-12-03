import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { formaterHorodatage } from "@/lib/domain/qg";
import {
  CLE_CONTACTS,
  ajouterContactUrgence,
  composerMessageUrgence,
  estContactUrgence,
  lienSms,
  lireContactsUrgence,
  retirerContactUrgence,
  telephoneValide,
  useContactsUrgence,
  type ContactUrgence,
} from "./contacts-urgence";
import { CLE_CONTACTS_ACTIFS, GestionContactsUrgence, useContactsUrgencePourAlerte } from "./gestion-contacts-urgence";

/** Affiche juste les contacts vus par un composant qui les lit. */
function ContactsAffiches() {
  return (
    <ul>
      {useContactsUrgence().map((contact) => (
        <li key={`${contact.nom}-${contact.telephone}`}>
          {contact.nom} : {contact.telephone}
        </li>
      ))}
    </ul>
  );
}

/** Affiche les contacts proposés à l'alerte (option active) : « (aucun) » quand la liste est vide. */
function ContactsPourAlerte() {
  const contacts = useContactsUrgencePourAlerte();
  return <p>{contacts.length > 0 ? contacts.map((c) => c.nom).join(", ") : "(aucun)"}</p>;
}

const SARAH: ContactUrgence = { nom: "Sarah", telephone: "+267 12 345 678" };

describe("contacts d'urgence sur le téléphone", () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("reconnaît un contact rempli et un téléphone avec assez de chiffres", () => {
    expect(estContactUrgence(SARAH)).toBe(true);
    expect(estContactUrgence({ nom: "", telephone: "123456" })).toBe(false);
    expect(estContactUrgence("Sarah")).toBe(false);
    expect(telephoneValide("+267 12 345 678")).toBe(true);
    expect(telephoneValide("abc")).toBe(false);
  });

  it("ajoute, garde puis retire un contact, enregistré sur le téléphone", () => {
    expect(ajouterContactUrgence("Sarah", " +267 12 345 678 ")).toBe(true);
    expect(lireContactsUrgence()).toEqual([SARAH]);
    expect(JSON.parse(localStorage.getItem(CLE_CONTACTS) ?? "[]")).toEqual([SARAH]);
    expect(ajouterContactUrgence("Karim", "06 12 34 56 78")).toBe(true);
    expect(lireContactsUrgence()).toHaveLength(2);
    retirerContactUrgence(SARAH);
    expect(lireContactsUrgence()).toEqual([{ nom: "Karim", telephone: "06 12 34 56 78" }]);
  });

  it("refuse un nom vide ou un téléphone sans assez de chiffres", () => {
    expect(ajouterContactUrgence("", "123456")).toBe(false);
    expect(ajouterContactUrgence("Sarah", "123")).toBe(false);
    expect(lireContactsUrgence()).toEqual([]);
  });

  it("ignore les entrées abîmées du stockage", () => {
    localStorage.setItem(CLE_CONTACTS, JSON.stringify([SARAH, "pas un contact", { nom: "", telephone: "1" }]));
    expect(lireContactsUrgence()).toEqual([SARAH]);
    localStorage.setItem(CLE_CONTACTS, "{json cassé");
    expect(lireContactsUrgence()).toEqual([]);
  });

  it("compose un lien sms: sans espace et un message encodé, avec ou sans position", () => {
    expect(lienSms(SARAH, "Message é vécu")).toBe(`sms:+26712345678?body=${encodeURIComponent("Message é vécu")}`);
    const avecPosition = composerMessageUrgence(Date.parse("2026-12-03T22:00:00Z"), {
      latitude: -22.56789,
      longitude: 17.1234,
    });
    // Heure du téléphone qui compose le SMS : on la calcule comme lui, quel que soit le fuseau de la machine de test.
    expect(avecPosition).toContain(`depuis le ${formaterHorodatage(new Date("2026-12-03T22:00:00Z"))}`);
    expect(avecPosition).toContain("Ma position : -22.5679, 17.1234.");
    const sansPosition = composerMessageUrgence(Date.parse("2026-12-03T22:00:00Z"), null);
    expect(sansPosition).toContain("préviens les secours.");
    expect(sansPosition).not.toContain("Ma position");
  });

  it("suit les contacts depuis un composant, sans redémarrer au rendu serveur", async () => {
    const { rerender } = render(<ContactsAffiches />);
    expect(screen.queryByText("Sarah : +267 12 345 678")).toBeNull();
    await act(async () => ajouterContactUrgence("Sarah", "+267 12 345 678"));
    rerender(<ContactsAffiches />);
    expect(screen.getByText("Sarah : +267 12 345 678")).toBeInTheDocument();
    await act(async () => retirerContactUrgence(SARAH));
    rerender(<ContactsAffiches />);
    expect(screen.queryByText("Sarah : +267 12 345 678")).toBeNull();
  });
});

describe("gestion des contacts d'urgence sur la page QG", () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function ajouterViaFormulaire() {
    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "Sarah" } });
    fireEvent.change(screen.getByLabelText("Téléphone"), { target: { value: "+267 12 345 678" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter le contact" }));
  }

  it("ajoute un contact saisi, le montre, puis le retire", async () => {
    render(<GestionContactsUrgence />);
    expect(screen.getByText("Aucun contact pour l'instant.")).toBeInTheDocument();
    await ajouterViaFormulaire();
    expect(screen.getByText("Sarah — +267 12 345 678")).toBeInTheDocument();
    expect(screen.getByText("Contact ajouté : il sera proposé sur l'écran « Tout va bien ? ».")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retirer Sarah" }));
    expect(screen.getByText("Aucun contact pour l'instant.")).toBeInTheDocument();
  });

  it("refuse une saisie incomplète et l'explique", async () => {
    render(<GestionContactsUrgence />);
    await ajouterViaFormulaire();
    fireEvent.change(screen.getByLabelText("Nom"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter le contact" }));
    expect(screen.getByText("Nom et téléphone obligatoires (au moins 6 chiffres).")).toBeInTheDocument();
    expect(screen.getByText("Sarah — +267 12 345 678")).toBeInTheDocument();
  });

  it("active l'option SMS seulement avec au moins un contact", async () => {
    render(<GestionContactsUrgence />);
    fireEvent.click(screen.getByRole("button", { name: "Proposer les SMS d'urgence sur l'écran d'alerte" }));
    expect(screen.getByText("Ajoute d'abord un contact : sans numéro, personne ne peut être prévenu.")).toBeInTheDocument();
    expect(localStorage.getItem(CLE_CONTACTS_ACTIFS)).toBeNull();
    await ajouterViaFormulaire();
    fireEvent.click(screen.getByRole("button", { name: "Proposer les SMS d'urgence sur l'écran d'alerte" }));
    expect(localStorage.getItem(CLE_CONTACTS_ACTIFS)).toBe("oui");
    expect(screen.getByRole("button", { name: "Ne plus proposer les SMS d'urgence" })).toBeInTheDocument();
  });

  it("ne propose à l'alerte que les contacts, et seulement si l'option est active", async () => {
    const { rerender } = render(<ContactsPourAlerte />);
    expect(screen.getByText("(aucun)")).toBeInTheDocument();
    await act(async () => ajouterContactUrgence("Sarah", "+267 12 345 678"));
    localStorage.setItem(CLE_CONTACTS_ACTIFS, "oui");
    rerender(<ContactsPourAlerte />);
    expect(screen.getByText("Sarah")).toBeInTheDocument();
    localStorage.removeItem(CLE_CONTACTS_ACTIFS);
    rerender(<ContactsPourAlerte />);
    expect(screen.getByText("(aucun)")).toBeInTheDocument();
  });
});
