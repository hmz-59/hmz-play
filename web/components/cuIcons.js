// Petites icônes au trait pour les pages client (aria-hidden : le texte à côté dit ce qu'elles font).
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, viewBox: '0 0 24 24' };
export const IconCar = () => <svg {...S}><path d="M5 16V11.5L7 6.5h10l2 5V16" /><path d="M3.5 16h17v2.5h-17z" /><circle cx="7.5" cy="18.5" r="1.5" /><circle cx="16.5" cy="18.5" r="1.5" /><path d="M5 11.5h14" /></svg>;
export const IconChat = () => <svg {...S}><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9.5h8M8 12.5h5" /></svg>;
export const IconBack = () => <svg {...S}><path d="M15 5l-7 7 7 7" /></svg>;
export const IconMic = () => <svg {...S}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" /></svg>;
export const IconStop = () => <svg {...S}><rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" /></svg>;
export const IconSend = () => <svg {...S}><path d="M5 12h13M13 6l6 6-6 6" /></svg>;
