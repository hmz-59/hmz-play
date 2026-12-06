'use client';
import { usePathname } from 'next/navigation';
import { BRAND, LAUNCH_PRICE, PRICE_MONTH, LAUNCH_SEATS } from '@/lib/brand';
import { Seats } from './Live';

const LINKS = [['/chauffeurs', 'Chauffeurs'], ['/etablissements', 'Établissements'], ['/particuliers', 'Particuliers'], ['/tarifs', 'Tarifs']];

export function Nav() {
  const path = usePathname();
  return (
    <header className="pm-nav">
      <a href="/tarifs" className="pm-promo">Prix de lancement : {LAUNCH_PRICE} € par mois au lieu de {PRICE_MONTH} €, + carte NFC offerte, pour les {LAUNCH_SEATS} premiers chauffeurs. <Seats className="pm-promo-left" before="Encore " after=" places." fallback="" /> <u>Voir l’offre</u></a>
      <div className="pm-in pm-row">
        <a href="/" className="pm-logo"><span className="pm-mark" />{BRAND}</a>
        <nav className="pm-links">
          {LINKS.map(([h, t]) => <a key={h} href={h} className={path === h ? 'on' : ''} aria-current={path === h ? 'page' : undefined}>{t}</a>)}
          <a href="/#pack" className="pm-packlink">Pack voiture <em>Bientôt</em></a>
        </nav>
        <div className="pm-row pm-navr">
          <a className="pm-navlink" href="/connexion">Se connecter</a>
          <a className="pm-btn mint sm" href="/connexion?mode=signup">Essayer</a>
        </div>
      </div>
      <nav className="pm-mlinks">{LINKS.map(([h, t]) => <a key={h} href={h} className={path === h ? 'on' : ''}>{t}</a>)}<a href="/#pack" className="pm-packlink">Pack voiture <em>Bientôt</em></a></nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="pm-foot">
      <div className="pm-in pm-foot-in">
        <div className="pm-foot-brand"><span className="pm-logo"><span className="pm-mark" />{BRAND}</span><p>L’appli des chauffeurs VTC et taxis qui travaillent en direct. Faite à Lille.</p></div>
        <div className="pm-foot-col"><b>Produit</b><a href="/chauffeurs">Chauffeurs</a><a href="/etablissements">Établissements</a><a href="/particuliers">Particuliers</a><a href="/tarifs">Tarifs et parrainage</a></div>
        <div className="pm-foot-col"><b>Compte</b><a href="/connexion">Se connecter</a><a href="/connexion?mode=signup">Créer un compte</a><a href="/client">Espace client</a></div>
      </div>
      <div className="pm-in pm-foot-legal">© {new Date().getFullYear()} {BRAND} · <a href="/mentions-legales">Mentions légales</a> · <a href="/conditions">Conditions</a> · <a href="/confidentialite">Confidentialité</a></div>
    </footer>
  );
}

export function Final({ title = 'Vos clients, en direct.', cta = 'Essayer 14 jours gratuits', href = '/connexion?mode=signup' }) {
  return (
    <section className="pm-final">
      <div className="pm-in pm-center-col"><h2>{title}</h2><a className="pm-btn mint" href={href}>{cta}</a></div>
    </section>
  );
}

export function Faq({ items, title = 'Questions' }) {
  return (
    <section className="pm-sec pm-top">
      <div className="pm-in pm-split">
        <h2>{title}</h2>
        <div className="pm-faq">{items.map(([q, r]) => <details key={q}><summary>{q}</summary><p>{r}</p></details>)}</div>
      </div>
    </section>
  );
}
