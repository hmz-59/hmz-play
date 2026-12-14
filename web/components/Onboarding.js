'use client';
import { BRAND } from '@/lib/brand';
import { useEffect, useState } from 'react';
import { isInstalled, canPrompt, promptInstall } from '@/components/InstallApp';
import Permissions from '@/components/Permissions';
import { getMe, saveMe } from '@/lib/clientStore';

// Accueil du client, une seule fois : 1. son nom et son téléphone, 2. l'appli sur l'écran d'accueil, 3. localisation et notifications.
// Chaque étape déjà faite est sautée (nom connu, appli installée, autorisations données).
// tant que l'appli n'est pas sur l'écran d'accueil, le tuto revient à chaque visite (au plus une fois toutes les 12 h)
const done = (k) => { try { const v = Number(localStorage.getItem(`hmz-ob-${k}`)); return v > 1 && Date.now() - v < 12 * 3600e3; } catch { return false; } };
const mark = (k) => { try { localStorage.setItem(`hmz-ob-${k}`, String(Date.now())); } catch {} };

export function onboardingSteps() {
  const me = getMe();
  const installed = isInstalled();
  const steps = [];
  if (!me.name || !me.phone) steps.push('name');
  if (!installed && !done('install')) steps.push('install');
  let perms = false;
  try { perms = localStorage.getItem('hmz-perms') === '1'; } catch {}
  if (installed && !perms) steps.push('perms');
  return steps;
}

export default function Onboarding({ driver, onDone, start = '' }) {
  // icône ajoutée depuis la page d'un chauffeur : l'appli s'ouvrira sur lui
  useEffect(() => {
    if (!start) return;
    let l = document.querySelector('link[rel="manifest"]');
    if (!l) { l = document.createElement('link'); l.rel = 'manifest'; document.head.appendChild(l); }
    l.href = `/m?d=${encodeURIComponent(start)}`;
  }, [start]);
  const [steps] = useState(onboardingSteps);
  const [i, setI] = useState(0);
  const next = () => (i + 1 < steps.length ? setI(i + 1) : onDone());
  const step = steps[i];
  if (!step) return null;
  if (step === 'perms') return <Permissions onDone={next} />;
  return (
    <div className="pm" role="dialog" aria-modal="true" aria-labelledby="ob-t">
      <div className="pm-card">
        {steps.length > 1 && <div className="ob-dots" aria-label={`Étape ${i + 1} sur ${steps.length}`}>{steps.map((s, k) => <i key={s} className={k <= i ? 'on' : ''} />)}</div>}
        {step === 'name' && <NameStep driver={driver} next={next} />}
        {step === 'install' && <InstallStep driver={driver} next={() => { mark('install'); next(); }} />}
      </div>
    </div>
  );
}

function NameStep({ driver, next }) {
  const me = getMe();
  const [name, setName] = useState(me.name || '');
  const [phone, setPhone] = useState(me.phone || '');
  const ok = name.trim().length >= 2 && phone.replace(/\D/g, '').length >= 9;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!ok) return; saveMe({ ...getMe(), name: name.trim(), phone: phone.trim() }); next(); }} style={{ display: 'contents' }}>
      <span className="pm-mark" aria-hidden="true" />
      <h2 id="ob-t">Bienvenue chez {BRAND}</h2>
      <p>Votre nom et votre numéro, une seule fois : vos réservations seront remplies d’avance et votre chauffeur pourra vous joindre.</p>
      <label className="field">Prénom et nom<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required autoFocus /></label>
      <label className="field">Téléphone<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" inputMode="tel" required /></label>
      <button type="submit" className="cu-btn brand full" disabled={!ok}>Continuer</button>
      <p className="pm-fine">Gardé uniquement sur ce téléphone et transmis à votre chauffeur quand vous réservez.</p>
    </form>
  );
}

function CopyLink() {
  const [ok, setOk] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(location.href); setOk(true); } catch { /* rien */ } };
  return <button type="button" className="cu-btn brand full" onClick={copy}>{ok ? 'Lien copié ✓ Ouvrez Safari' : 'Copier le lien'}</button>;
}

function InstallStep({ driver, next }) {
  const [prompt, setPrompt] = useState(false);
  const [os, setOs] = useState('other');
  useEffect(() => {
    const ua = navigator.userAgent;
    setOs(/iphone|ipad|ipod/i.test(ua) ? 'ios' : /android/i.test(ua) ? 'android' : 'other');
    setPrompt(canPrompt());
    const f = () => setPrompt(true);
    window.addEventListener('hmz-install-ready', f);
    return () => window.removeEventListener('hmz-install-ready', f);
  }, []);
  const install = async () => { const r = await promptInstall(); if (r === 'accepted') next(); };
  // iPhone dans l'appli Google, Chrome, Instagram, Facebook… : seul Safari crée une vraie appli
  const notSafari = os === 'ios' && typeof navigator !== 'undefined' && /crios|fxios|edgios|gsa\/|instagram|fban|fbav|snapchat|tiktok|line\//i.test(navigator.userAgent);
  const steps = os === 'ios'
    ? [['share', <>Touchez <b>Partager</b> <Ico k="share" /> en bas de l’écran.</>], ['plus', <>Choisissez <b>Sur l’écran d’accueil</b> <Ico k="plus" /> (faites défiler si besoin).</>], ['check', <>Touchez <b>Ajouter</b>, puis ouvrez <b>{BRAND}</b> depuis l’écran d’accueil.</>]]
    : [['dots', <>Touchez le menu <b>⋮</b> en haut à droite.</>], ['plus', <>Choisissez <b>Installer l’application</b> ou <b>Ajouter à l’écran d’accueil</b>.</>], ['check', <>Ouvrez <b>{BRAND}</b> depuis l’écran d’accueil.</>]];
  // iPhone hors Safari : un seul écran, simple, pour passer dans Safari
  if (notSafari) return (
    <>
      <span className="pm-mark" aria-hidden="true" />
      <h2 id="ob-t">Ouvrez cette page dans Safari</h2>
      <p>Sur iPhone, seule Safari installe {BRAND} comme une vraie appli, avec les notifications.</p>
      <ol className="ob-steps">
        <li><span className="n">1</span><span className="t">Copiez le lien avec le bouton ci-dessous.</span></li>
        <li><span className="n">2</span><span className="t">Ouvrez <b>Safari</b> et collez-le dans la barre d’adresse.</span></li>
      </ol>
      <CopyLink />
      <button type="button" className="ob-later" onClick={next}>Continuer sans l’appli</button>
    </>
  );
  return (
    <>
      <span className="pm-mark" aria-hidden="true" />
      <h2 id="ob-t">Ajoutez {BRAND} à votre écran d’accueil</h2>
      <p>Réservez en un geste et suivez votre chauffeur en direct.{os === 'ios' ? ' Sur iPhone, c’est indispensable pour recevoir les notifications.' : ''}</p>
      {prompt ? (
        <button type="button" className="cu-btn brand full" onClick={install}>Installer l’appli</button>
      ) : (
        <ol className="ob-steps">
          {steps.map(([, txt], k) => (
            <li key={k}><span className="n">{k + 1}</span><span className="t">{txt}</span></li>
          ))}
        </ol>
      )}
      {!prompt && <button type="button" className="cu-btn brand full" onClick={next}>C’est fait</button>}
      <button type="button" className="ob-later" onClick={next}>Plus tard</button>
    </>
  );
}

function Ico({ k }) { return <StepIco k={k} />; }

function StepIco({ k }) {
  const d = {
    share: 'M12 3v12M8 7l4-4 4 4M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8',
    plus: 'M4 4h16v16H4zM12 8v8M8 12h8',
    check: 'm5 12 5 5 9-10',
    dots: 'M12 5h.01M12 12h.01M12 19h.01',
  }[k];
  return <svg className="ob-ico" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}
