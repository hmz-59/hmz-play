// Retour à l'accueil de l'appli client (mes chauffeurs, mes courses, mon compte)
export default function HomeLink() {
  return (
    <a href="/client" className="pp-home" aria-label="Accueil">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5M5.5 9.5V20h5v-5.5h3V20h5V9.5" /></svg>
      <span>Accueil</span>
    </a>
  );
}
