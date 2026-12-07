// Icônes au trait des pages particuliers (décoratives : le texte à côté dit ce qu'elles font).
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, viewBox: '0 0 24 24' };
export const ITrain = () => <svg {...S}><rect x="6" y="3" width="12" height="13" rx="3" /><path d="M6 10h12M9 20l-1.5 1.5M15 20l1.5 1.5" /><circle cx="9.5" cy="13" r=".6" fill="currentColor" /><circle cx="14.5" cy="13" r=".6" fill="currentColor" /></svg>;
export const IPlane = () => <svg {...S}><path d="M10.5 13.5L3 11l1.5-1.5 7.5 1L16.5 6a2 2 0 013 3L15 13.5l1 7.5-1.5 1.5-2.5-7.5" /></svg>;
export const IShield = () => <svg {...S}><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>;
export const ITag = () => <svg {...S}><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.3" /></svg>;
export const ICard = () => <svg {...S}><rect x="3" y="6" width="18" height="12" rx="2.5" /><path d="M3 10h18M7 15h3" /></svg>;
export const IUndo = () => <svg {...S}><path d="M4 12a8 8 0 108-8H8" /><path d="M10 1L7 4l3 3" /></svg>;
export const IPhone = () => <svg {...S}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a1 1 0 01-1 1A16 16 0 014 5a1 1 0 011-1z" /></svg>;
export const IMap = () => <svg {...S}><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0113 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>;
export const IClose = () => <svg {...S}><path d="M6 6l12 12M18 6L6 18" /></svg>;
export const IStar = () => <svg {...S}><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" /></svg>;
