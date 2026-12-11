import { serviceClient } from './supa';
import { notifyUser } from './push';

// Détection de fraude : on enregistre tout, on prévient l'admin tout de suite pour ce qui est grave.
// severity : 1 à surveiller, 2 suspect, 3 grave.
export const FRAUD = {
  'car-key-wrong': ['Code de liaison voiture erroné (tentative possible)', 1],
  'device-shared': ['Appareil déjà utilisé par un autre compte chauffeur', 3],
  'session-cut': ['Connexion sur un autre appareil : ancienne session coupée', 1],
  'identity-clash': ['Identité déjà utilisée par un autre compte (SIRET, VTC, carte pro ou téléphone)', 3],
  'signup-phone-taken': ['Inscription avec un téléphone déjà utilisé', 2],
  'signup-temp-mail': ['Inscription avec une adresse e-mail jetable', 2],
  'login-fail': ['Mots de passe faux à répétition', 2],
  'duplicate-account': ['Compte en double d’un autre compte', 3],
  'doc-reused': ['Pièce identique à celle d’un autre chauffeur', 3],
  'doc-renamed': ['Identité modifiée après vérification', 2],
  'gps-jump': ['Position GPS impossible (saut de plus de 250 km/h)', 2],
  'price-hike': ['Prix gonflé par rapport à l’estimation', 2],
  'self-booking': ['Le chauffeur réserve chez lui-même', 2],
  'cancel-late-try': ['Tentative d’annuler une course après son heure', 2],
  'stuck-rides': ['Courses acceptées jamais terminées', 2],
  'client-no-show': ['Client qui annule à la dernière minute à répétition', 1],
  'referral-abuse': ['Parrainage avec le même moyen de paiement', 3],
};

export async function flag(kind, { userId = null, bookingId = null, detail = '' } = {}) {
  try {
    const [, severity] = FRAUD[kind] || ['', 1];
    const svc = serviceClient();
    const { error } = await svc.from('fraud_events').insert({ kind, severity, user_id: userId, booking_id: bookingId, detail: String(detail || '').slice(0, 300) || null });
    if (error || severity < 3) return; // déjà signalé aujourd'hui, ou pas grave
    const { data: admins } = await svc.from('profiles').select('id').eq('role', 'admin');
    for (const a of admins || []) await notifyUser(a.id, { title: 'Alerte fraude', body: FRAUD[kind][0], url: '/admin?tab=fraude', tag: `fraud-${kind}` }).catch(() => {});
  } catch { /* la détection ne doit jamais bloquer l'appli */ }
}
