// L'IA de l'appli (Claude d'Anthropic) : traduction, lecture d'un message de réservation, bilan du mois.
// Sans clé ANTHROPIC_API_KEY, tout continue de marcher, simplement sans IA.
const KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';
export const aiOn = Boolean(KEY);

export async function ai(system, user, max = 600) {
  if (!KEY) return null;
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: max, system, messages: [{ role: 'user', content: user }] }),
    signal: AbortSignal.timeout(20000),
    cache: 'no-store',
  }).catch(() => null);
  if (!r?.ok) return null;
  const j = await r.json().catch(() => null);
  return j?.content?.map((c) => c.text || '').join('').trim() || null;
}

const json = (t) => { try { return JSON.parse(String(t).replace(/^```(json)?|```$/g, '').trim()); } catch { return null; } };
export const LANG = /^[a-z]{2}$/;

// Traduit un message court entre le client et le chauffeur. Rend null si rien à traduire.
export async function translate(text, to) {
  if (!LANG.test(to || '')) return null;
  const out = await ai(
    `Tu traduis des messages courts entre un client et son chauffeur VTC. Traduis le texte de l'utilisateur dans la langue de code ISO "${to}". Garde le ton, les noms propres, les numéros et les adresses. Réponds uniquement avec la traduction, sans guillemets ni commentaire. Si le texte est déjà dans cette langue, réponds exactement: =`,
    text, 400);
  if (!out || out === '=' || out.toLowerCase() === text.toLowerCase()) return null;
  return out.slice(0, 1000);
}

// Lit un e-mail ou un message WhatsApp de client et remplit la réservation.
export async function parseBooking(text, today) {
  const out = await ai(
    `Tu aides la réception d'un établissement à réserver un chauffeur. Lis le message collé et extrais la demande. Nous sommes le ${today} (fuseau Europe/Paris).
Réponds uniquement en JSON, sans texte autour, avec ces clés (chaîne vide si inconnu) :
{"to":"destination ou adresse d'arrivée","from":"adresse de départ seulement si différente de l'établissement","date":"AAAA-MM-JJ","time":"HH:MM, heure de prise en charge","guest":"nom du client","phone":"téléphone","room":"chambre","flight":"numéro de vol ou de train","passengers":"nombre","note":"bagages, siège enfant, consignes utiles, en français, court"}
Si un vol ou train arrive à une heure donnée et que le client doit être pris à l'arrivée, l'heure de prise en charge est l'heure d'arrivée. Pour un départ en avion sans heure de prise en charge précisée, mets 2h30 avant le vol pour un vol international et 2h avant sinon, et indique-le dans note.`,
    text.slice(0, 4000), 500);
  return json(out);
}

// Bilan du mois en quelques phrases pour la direction de l'établissement.
export async function monthSummary(name, label, r) {
  return ai(
    `Tu écris le bilan mensuel du service chauffeurs d'un établissement, pour sa direction. En français, 4 à 6 phrases courtes, ton professionnel et simple, sans titre ni liste, sans inventer de chiffres. Termine par une piste concrète d'amélioration si les chiffres en montrent une.`,
    `Établissement : ${name}. Mois : ${label}. Chiffres : ${JSON.stringify(r)}`, 500);
}
