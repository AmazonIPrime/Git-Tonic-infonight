/**
 * Zone lue par les lecteurs d'écran : le texte de la dernière alerte (vue.annonce). Montée pendant toute la
 * navigation ; le texte est remplacé à chaque nouvelle alerte (numero), même identique à la précédente
 * (seconde sortie d'itinéraire), pour être annoncé de nouveau.
 */
export function AnnonceNavigation({ texte, numero }: Readonly<{ texte: string; numero: number }>) {
  return (
    <div aria-live="assertive" aria-atomic="true" className="sr-only">
      <span key={numero}>{texte}</span>
    </div>
  );
}
