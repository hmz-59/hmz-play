// Couleur de l'établissement appliquée aux pages client, avec un texte lisible par-dessus (blanc ou encre).
const DEFAULT = '#1f3a33';
const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : /^#[0-9a-f]{3}$/i.test(c || '') ? `#${c.slice(1).split('').map((x) => x + x).join('')}` : null);

export function brandStyle(color) {
  const c = hex(color) || DEFAULT;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // contraste comparé avec le blanc et avec l'encre : on garde le plus lisible
  const onBrand = (1.05 / (lum + 0.05)) >= ((lum + 0.05) / 0.0598) ? '#ffffff' : '#14181b';
  return { '--brand': c, '--on-brand': onBrand };
}

// Une image de l'établissement n'est affichée que si c'est une adresse https.
export const safeImg = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'()<>]+$/i.test(u) ? u : null);
