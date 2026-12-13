'use client';
import { useEffect } from 'react';

// Erreur inattendue dans une page : on propose de réessayer sans perdre l'utilisateur.
export default function Error({ error, reset }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="sys-page">
      <div className="sys-card">
        <span className="sys-mark" aria-hidden="true" />
        <h1>Un souci d’affichage</h1>
        <p>Cette page n’a pas pu se charger. Vérifiez votre connexion, puis réessayez.</p>
        <div className="sys-actions">
          <button type="button" className="sys-btn main" onClick={() => reset()}>Réessayer</button>
          <a className="sys-btn" href="/">Accueil</a>
        </div>
      </div>
    </main>
  );
}
