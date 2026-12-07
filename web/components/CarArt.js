// Illustration de la voiture du chauffeur, à sa vraie couleur : aucune photo à prendre.
// Berline par défaut, van à partir de 6 places.
const COLORS = [
  [/noir|black/i, '#17191c'], [/blanc|white|nacr/i, '#eeeeec'], [/argent|silver|alu/i, '#b9bec3'], [/gris|grey|gray|anthracite/i, '#5d6369'],
  [/bleu nuit|marine|navy/i, '#1b2640'], [/bleu|blue/i, '#2a4f86'], [/bordeaux|burgundy/i, '#5a1a24'], [/rouge|red/i, '#8e1f24'],
  [/vert|green/i, '#25463a'], [/marron|brun|brown|chocolat/i, '#4f3425'], [/beige|sable|champagne/i, '#c8b892'], [/or|gold/i, '#a8884a'],
];
export const carHex = (color) => (COLORS.find(([re]) => re.test(color || '')) || [null, '#1c1f23'])[1];
const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

export default function CarArt({ color, seats = 4, id = 'c' }) {
  const base = carHex(color);
  const light = shade(base, 0.32);
  const dark = shade(base, -0.35);
  const van = Number(seats) >= 6;
  const body = van
    ? 'M22,96 L22,56 C22,42 30,33 46,32 L236,30 C254,30 266,37 276,50 L298,72 C308,74 314,82 314,92 L314,98 C314,102 310,104 306,104 L30,104 C25,104 22,101 22,98 Z'
    : 'M20,90 C20,80 28,74 40,72 L94,66 C112,50 132,40 162,38 L208,38 C230,38 248,48 264,64 L294,70 C306,72 312,80 312,90 L312,96 C312,100 308,102 304,102 L28,102 C23,102 20,99 20,94 Z';
  const glass = van
    ? ['M44,40 L120,38 L120,62 L36,64 C36,50 38,42 44,40 Z', 'M126,38 L200,37 L200,62 L126,62 Z', 'M206,37 L236,37 C250,37 260,44 268,56 L272,62 L206,62 Z']
    : ['M106,66 C120,52 138,45 162,44 L186,44 L186,66 Z', 'M192,44 L208,44 C226,44 240,52 252,66 L192,66 Z'];
  const wheels = van ? [82, 254] : [80, 254];
  const wy = van ? 104 : 102;
  return (
    <svg viewBox="0 0 334 130" role="img" aria-label={`Voiture ${color || ''}`.trim()} className="car-art">
      <defs>
        <linearGradient id={`${id}-b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={light} /><stop offset=".55" stopColor={base} /><stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2b3238" /><stop offset=".5" stopColor="#0e1114" /><stop offset="1" stopColor="#1d2328" />
        </linearGradient>
        <radialGradient id={`${id}-s`} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#000" stopOpacity=".45" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="167" cy={wy + 14} rx="150" ry="9" fill={`url(#${id}-s)`} />
      <path d={body} fill={`url(#${id}-b)`} />
      {glass.map((g) => <path key={g} d={g} fill={`url(#${id}-g)`} />)}
      <path d={van ? 'M30,74 L306,76' : 'M36,78 L304,79'} stroke="#fff" strokeOpacity=".22" strokeWidth="1.4" fill="none" />
      <path d={van ? 'M300,80 L312,82' : 'M296,76 L310,80'} stroke="#f6e7b8" strokeWidth="3" strokeLinecap="round" />
      <path d="M24,86 L32,86" stroke="#b3261e" strokeWidth="3" strokeLinecap="round" />
      {wheels.map((x) => (
        <g key={x}>
          <circle cx={x} cy={wy} r="19" fill="#0c0e10" />
          <circle cx={x} cy={wy} r="11" fill="#9aa1a8" />
          <circle cx={x} cy={wy} r="11" fill="none" stroke="#5b6268" strokeWidth="2" strokeDasharray="3 3" />
          <circle cx={x} cy={wy} r="3.5" fill="#3a4046" />
        </g>
      ))}
    </svg>
  );
}
