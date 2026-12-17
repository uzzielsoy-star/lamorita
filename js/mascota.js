// La familia lamorita: la abuela mora y sus nietos, dibujados como calcomanía (fuente: personajes/ del proyecto).
// mascota('abuela', { pose: 'plato' | 'abrazo' | 'ay' | 'cabeza', expr: 'sonrisa' | 'platicando' | 'consejo' | 'sorpresa' | 'dormida' | 'guiño' })
// mascota('nieta' | 'nieto' | 'chiquita')
const INK = '#1F140F', CR = '#FBF1E3', P = '#833089', PD = '#5A1C60', PL = '#A24FAA', CK = '#D59A5B', PK = '#EE86AE';
let n = 0;

const defs = u => `<defs>
<pattern id="ht${u}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="3.5" cy="3.5" r="1.45" fill="${PD}"/></pattern>
<pattern id="hc${u}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="3" cy="3" r="1.1" fill="#A9642C"/></pattern>
<pattern id="hp${u}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="3" cy="3" r="1.1" fill="#C9527F"/></pattern>
<filter id="st${u}" x="-20%" y="-20%" width="140%" height="140%">
<feMorphology in="SourceAlpha" operator="dilate" radius="11" result="d"/><feFlood flood-color="${CR}"/><feComposite in2="d" operator="in" result="b"/>
<feMorphology in="SourceAlpha" operator="dilate" radius="13" result="d2"/><feFlood flood-color="${INK}"/><feComposite in2="d2" operator="in" result="e"/>
<feMerge><feMergeNode in="e"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;

// Tubos (brazos y piernas): primero todas las líneas oscuras, luego el relleno crema.
const tubos = (ds, w = 36, f = 24) => {
  const L = (d, c, s) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return ds.map(d => L(d, INK, w)).join('') + ds.map(d => L(d, CR, f)).join('');
};
const dedos = (x, y, fs, w = 24, f = 12, extra = '') =>
  fs.map(([a, b, c, d]) => `<path d="M${x + a} ${y + b} L${x + c} ${y + d}" stroke="${INK}" stroke-width="${w}" stroke-linecap="round"/>`).join('')
  + `<circle cx="${x}" cy="${y}" r="22" fill="${INK}"/>`
  + fs.map(([a, b, c, d]) => `<path d="M${x + a} ${y + b} L${x + c} ${y + d}" stroke="${CR}" stroke-width="${f}" stroke-linecap="round"/>`).join('')
  + `<circle cx="${x}" cy="${y}" r="16" fill="${CR}"/>${extra}`;
const saluda = (x, y) => `<g class="mano">${dedos(x, y, [[0, 0, -18, -28], [0, 0, -4, -36], [0, 0, 12, -34], [0, 0, 24, -22], [-10, 6, -26, -2]])}</g>`;
const puno = (x, y) => `<circle cx="${x}" cy="${y}" r="22" fill="${INK}"/><circle cx="${x}" cy="${y}" r="16" fill="${CR}"/>`
  + `<path d="M${x - 10} ${y - 6} q6 -4 10 2 M${x} ${y - 8} q6 -4 10 2" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
const paz = (x, y) => `<g class="mano">${dedos(x, y - 6, [[-6, -6, -16, -38], [6, -6, 14, -40], [-14, 2, -26, -4]], 25, 13,
  `<path d="M${x - 12} ${y} q12 8 22 -4" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`)}</g>`;
const galleta = (x, y, r, u) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${CK}" stroke="${INK}" stroke-width="6"/>`
  + `<circle cx="${x}" cy="${y}" r="${r - 3}" fill="url(#hc${u})" opacity=".45"/>`
  + `<path d="M${x} ${y} a4 4 0 1 1 8 0 a12 12 0 1 1 -24 0 a20 20 0 1 1 40 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" transform="translate(${x} ${y}) scale(${r / 18}) translate(${-x} ${-y})"/>`;
const plato = (x, y, u) => `<ellipse cx="${x}" cy="${y}" rx="50" ry="13" fill="${CR}" stroke="${INK}" stroke-width="6"/>`
  + galleta(x - 22, y - 14, 18, u) + galleta(x + 20, y - 14, 18, u) + galleta(x - 1, y - 30, 18, u);
const pantufla = (x, y, flip) => `<g transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}"><path d="M-26 6 C -26 -12 -8 -16 4 -12 L 30 -4 C 46 0 46 16 32 18 L -18 18 C -28 18 -28 12 -26 6 Z" fill="${CR}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`
  + `<path d="M-24 11 L 40 11" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><circle cx="26" cy="-4" r="9" fill="${P}" stroke="${INK}" stroke-width="5"/></g>`;
const TENIS = 'M-16 -14 C -16 -30 6 -32 12 -18 L 38 -8 C 54 -2 54 18 40 20 L -18 20 C -28 20 -28 -6 -16 -14 Z';
const tenis = (x, y, flip, u) => `<g transform="translate(${x} ${y}) scale(${flip ? -1.18 : 1.18} 1.18)"><clipPath id="tn${u}${x}"><path d="${TENIS}"/></clipPath>`
  + `<path d="${TENIS}" fill="${CR}"/><rect x="-30" y="9" width="90" height="12" fill="${P}" clip-path="url(#tn${u}${x})"/><path d="M-24 9 L 52 9" stroke="${INK}" stroke-width="4.5"/>`
  + `<path d="M6 -16 l7 6 M14 -13 l7 6" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M-10 -3 L 18 3" stroke="${P}" stroke-width="5" stroke-linecap="round"/>`
  + `<path d="${TENIS}" fill="none" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/></g>`;

// Cuerpo: mora lisa con sombra punteada (abuela r=100 en 200,234; nietos r=80 en 200,250).
const mora = (u, cx, cy, r, fill, sombra, opSombra) => `<clipPath id="bc${u}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`
  + `<mask id="sh${u}"><rect x="0" y="0" width="400" height="500" fill="#fff"/><circle cx="${cx - r * 0.2}" cy="${cy - r * 0.24}" r="${r}" fill="#000"/></mask>`
  + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`
  + (r === 100 ? `<rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="url(#ht${u})" opacity=".25" clip-path="url(#bc${u})"/>` : '')
  + `<g clip-path="url(#bc${u})"><rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="${sombra}" opacity="${opSombra}" mask="url(#sh${u})"/>`
  + `<rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="url(#ht${u})" mask="url(#sh${u})"/></g>`
  + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${INK}" stroke-width="7"/>`;
const hojaAbuela = `<path d="M202 136 q2 -10 -2 -18" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M202 136 q2 -10 -2 -18" fill="none" stroke="${P}" stroke-width="5" stroke-linecap="round"/>`
  + `<path d="M200 120 C 208 92 238 80 262 86 C 254 112 228 126 200 120 Z" fill="${P}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><path d="M208 114 Q 230 102 252 92" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
const hojaNieto = `<g class="hoja"><path d="M202 172 q2 -10 -2 -16" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><path d="M202 172 q2 -10 -2 -16" fill="none" stroke="${P}" stroke-width="4.5" stroke-linecap="round"/>`
  + `<path d="M200 158 C 206 136 230 126 250 131 C 244 152 222 163 200 158 Z" fill="${P}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/><path d="M207 153 Q 225 143 242 136" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/></g>`;

function caraAbuela(expr, u) {
  const cachete = x => `<ellipse cx="${x}" cy="248" rx="20" ry="14" fill="${PK}" stroke="${INK}" stroke-width="5"/><ellipse cx="${x}" cy="248" rx="17" ry="11" fill="url(#hp${u})" opacity=".5"/>`
    + `<path d="M${x - 8} 242 q4 -3 9 -1" fill="none" stroke="${CR}" stroke-width="3.5" stroke-linecap="round"/>`;
  const arco = (x, abajo) => `<path d="M${x - 13} 219 Q${x} ${abajo ? 229 : 203} ${x + 13} 219" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`;
  const punto = (x, y = 214) => `<circle cx="${x}" cy="${y}" r="7.5" fill="${INK}"/><circle cx="${x - 2.5}" cy="${y - 2.5}" r="2.2" fill="${CR}"/>`;
  const ceja = (x, y, rot) => `<rect x="${x - 13}" y="${y}" width="26" height="10" rx="5" fill="#D8D2DC" stroke="${INK}" stroke-width="4.5" transform="rotate(${rot} ${x} ${y + 5})"/>`;
  const ojos = {
    sonrisa: arco(174) + arco(226), platicando: arco(174) + arco(226), dormida: arco(174, true) + arco(226, true),
    consejo: arco(174) + punto(226, 215), guiño: punto(174) + arco(226), sorpresa: punto(174) + punto(226),
  }[expr] || arco(174) + arco(226);
  const cejas = {
    consejo: ceja(174, 175, -4) + ceja(226, 163, 10), sorpresa: ceja(174, 161, -12) + ceja(226, 161, 12),
  }[expr] || ceja(174, 173, -6) + ceja(226, 173, 6);
  const boca = {
    platicando: `<path d="M184 250 Q200 278 216 250 Z" fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M192 264 Q200 258 208 264 Q200 270 192 264Z" fill="#F07AA0"/>`,
    consejo: `<path d="M190 254 q12 8 24 -4" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
    sorpresa: `<ellipse cx="200" cy="258" rx="7" ry="9" fill="${INK}"/>`,
    dormida: `<ellipse cx="200" cy="258" rx="5" ry="6" fill="${INK}"/>`,
  }[expr] || `<path d="M188 252 q12 12 24 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`;
  return `<g transform="translate(200 232) scale(1.12) translate(-200 -232)">${cachete(154)}${cachete(246)}`
    + `<circle cx="174" cy="214" r="25" fill="${CR}" fill-opacity=".32"/><circle cx="226" cy="214" r="25" fill="${CR}" fill-opacity=".32"/>${ojos}`
    + `<path d="M144 204 l-9 -5 M143 214 l-10 0 M256 204 l9 -5 M257 214 l10 0" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`
    + `<circle cx="174" cy="214" r="25" fill="none" stroke="${INK}" stroke-width="6"/><circle cx="226" cy="214" r="25" fill="none" stroke="${INK}" stroke-width="6"/>`
    + `<path d="M194 208 q6 -6 12 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>${cejas}${boca}</g>`;
}
const cabezaAbuela = (u, expr) => hojaAbuela + mora(u, 200, 234, 100, P, PD, 0.55)
  + `<path d="M116 222 q2 -24 18 -40" fill="none" stroke="${CR}" stroke-width="7" stroke-linecap="round"/><circle cx="114" cy="240" r="4" fill="${CR}"/>`
  + `<path d="M176 160 q24 -10 48 0 M184 172 q16 -6 32 0" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round" opacity=".8"/>`
  + `<g class="cara">${caraAbuela(expr, u)}</g>`;
const perlas = () => {
  let s = '';
  for (let i = 0; i < 11; i++) {
    const x = 140 + i * 12, y = 316 - 20 * Math.pow((x - 200) / 60, 2);
    s += `<circle cx="${x}" cy="${y.toFixed(1)}" r="7.5" fill="${CR}" stroke="${INK}" stroke-width="4"/>`;
  }
  return s + `<circle cx="200" cy="330" r="10" fill="${CR}" stroke="${INK}" stroke-width="4.5"/><circle cx="197" cy="327" r="3" fill="#fff"/>`;
};

const POSES = {
  plato: u => ({ brazos: ['M120 258 C 96 266 72 252 62 222', 'M280 256 C 312 254 326 222 324 190'], manos: plato(56, 200, u) + puno(62, 222) + saluda(326, 180) }),
  abrazo: () => ({ brazos: ['M120 256 C 86 250 70 220 74 188', 'M280 256 C 314 250 330 220 326 188'], manos: saluda(74, 182) + saluda(326, 182) }),
  ay: () => ({ brazos: ['M116 252 C 90 262 96 290 124 280', 'M284 252 C 310 262 304 290 276 280'], manos: saluda(128, 266) + saluda(272, 266) }),
};

function abuela(u, pose, expr) {
  if (pose === 'cabeza') return { vb: '62 56 276 300', g: cabezaAbuela(u, expr) };
  const p = (POSES[pose] || POSES.plato)(u);
  const piernas = ['M182 326 C 180 346 172 362 168 378', 'M220 326 C 222 346 230 362 234 378'];
  return {
    vb: '-14 50 420 390',
    g: tubos(piernas) + pantufla(160, 388, true) + pantufla(242, 388) + tubos(p.brazos) + cabezaAbuela(u, expr) + perlas() + p.manos,
  };
}

const ojoGrande = x => `<ellipse cx="${x}" cy="240" rx="17" ry="21" fill="${CR}" stroke="${INK}" stroke-width="5"/><ellipse cx="${x}" cy="237" rx="8.5" ry="10.5" fill="${INK}"/><circle cx="${x - 3}" cy="233" r="3.2" fill="${CR}"/>`;
const ojoRelax = (x, u) => `<ellipse cx="${x}" cy="240" rx="17" ry="21" fill="${CR}" stroke="${INK}" stroke-width="5"/><clipPath id="kl${u}${x}"><ellipse cx="${x}" cy="240" rx="17" ry="21"/></clipPath>`
  + `<rect x="${x - 20}" y="216" width="40" height="22" fill="${PL}" clip-path="url(#kl${u}${x})"/><path d="M${x - 18} 237 L${x + 18} 237" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
  + `<ellipse cx="${x + 8}" cy="247" rx="6.5" ry="8.5" fill="${INK}"/><circle cx="${x + 6}" cy="244" r="2.2" fill="${CR}"/>`;
const brillo = `<path d="M136 242 q2 -20 16 -34" fill="none" stroke="${CR}" stroke-width="6" stroke-linecap="round"/><circle cx="135" cy="257" r="3.5" fill="${CR}"/>`;
const cachetitos = `<ellipse cx="154" cy="272" rx="11" ry="7" fill="${PK}" opacity=".9"/><ellipse cx="246" cy="272" rx="11" ry="7" fill="${PK}" opacity=".9"/>`;
const cejaN = (x, y, rot) => `<rect x="${x - 11}" y="${y}" width="22" height="8" rx="4" fill="${CR}" stroke="${INK}" stroke-width="4" transform="rotate(${rot} ${x} ${y + 4})"/>`;

function nieto(u, quien) {
  const base = tubos(['M184 322 C 182 346 172 366 166 384', 'M218 322 C 220 346 230 366 236 384'], 32, 20) + tenis(160, 396, true, u) + tenis(244, 396, false, u);
  const cuerpo = mora(u, 200, 250, 80, PL, P, 0.6) + brillo;
  if (quien === 'nieta') {
    const mono = `<g transform="translate(184 170) rotate(-14)"><path d="M0 0 C -14 -20 -34 -12 -30 4 C -26 18 -10 12 0 0 Z M0 0 C 14 -20 34 -12 30 4 C 26 18 10 12 0 0 Z" fill="${PK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`
      + `<circle cx="0" cy="0" r="7" fill="${PK}" stroke="${INK}" stroke-width="5"/><path d="M-22 -2 q4 -6 10 -4 M22 -2 q-4 -6 -10 -4" fill="none" stroke="${CR}" stroke-width="3" stroke-linecap="round"/></g>`;
    return base + tubos(['M132 262 C 104 254 92 226 98 196', 'M268 262 C 296 254 308 226 302 196'], 32, 20) + hojaNieto + cuerpo + mono
      + cejaN(178, 200, -10) + cejaN(222, 200, 10) + ojoGrande(180) + ojoGrande(220) + cachetitos
      + `<path d="M184 272 Q200 298 216 272 Z" fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M192 286 Q200 280 208 286 Q200 292 192 286Z" fill="#F07AA0"/>`
      + saluda(96, 186) + saluda(304, 186);
  }
  if (quien === 'nieto') {
    const gorra = `<path d="M128 220 C 100 222 80 232 74 246 C 96 248 118 240 136 232 Z" fill="${P}" stroke="${INK}" stroke-width="5.5" stroke-linejoin="round"/>`
      + `<g clip-path="url(#bc${u})"><path d="M114 236 C 116 186 152 164 200 164 C 248 164 284 186 286 236 Q 200 214 114 236 Z" fill="${CR}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`
      + `<path d="M200 166 L200 222 M160 176 Q150 200 152 226 M240 176 Q250 200 248 226" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/></g>`
      + `<path d="M114 236 Q 200 214 286 236" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M118 228 Q 200 208 282 228" fill="none" stroke="${P}" stroke-width="5" stroke-linecap="round"/>`;
    return base + tubos(['M132 270 C 108 286 112 310 132 314', 'M268 262 C 298 256 312 226 306 200'], 32, 20) + hojaNieto + cuerpo + gorra
      + ojoRelax(180, u) + ojoRelax(220, u) + cachetitos + `<path d="M198 278 q12 9 24 -5" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`
      + puno(134, 314) + paz(308, 198);
  }
  // la más chiquita, con su galleta mordida
  const galletaMordida = `<mask id="mm${u}"><rect x="0" y="0" width="400" height="500" fill="#fff"/><circle cx="225.7" cy="300.9" r="11.9" fill="#000"/><circle cx="232.3" cy="317.4" r="9.9" fill="#000"/></mask>`
    + `<g mask="url(#mm${u})"><circle cx="200" cy="324" r="36" fill="${INK}"/><circle cx="200" cy="324" r="30" fill="${CK}"/><circle cx="200" cy="324" r="30" fill="url(#hc${u})" opacity=".45"/>`
    + `<path d="M200 324 a4 4 0 1 1 8 0 a12 12 0 1 1 -24 0 a20 20 0 1 1 40 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/></g>`;
  return `<g transform="translate(200 420) scale(.84) translate(-200 -420)">` + base
    + tubos(['M136 272 C 122 286 136 314 162 318', 'M264 272 C 278 286 264 314 238 318'], 32, 20) + hojaNieto + cuerpo
    + `<path d="M188 176 q-4 -14 6 -22" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
    + cejaN(178, 206, -6) + cejaN(222, 206, 6)
    + `<path d="M166 244 Q180 226 194 244 M206 244 Q220 226 234 244" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`
    + cachetitos + `<path d="M188 276 q6 6 12 0 q6 6 12 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
    + `<circle cx="236" cy="286" r="3" fill="${CK}" stroke="${INK}" stroke-width="2"/><circle cx="244" cy="278" r="2.4" fill="${CK}" stroke="${INK}" stroke-width="2"/>`
    + galletaMordida + puno(164, 322) + puno(236, 322) + '</g>';
}

export const NOMBRES = { abuela: 'La abuela lamorita', nieta: 'La nieta', nieto: 'El nieto', chiquita: 'La nieta más chiquita' };

export function mascota(quien = 'abuela', { pose = 'plato', expr = 'sonrisa', cls = '', alt = '' } = {}) {
  const u = `m${++n}`;
  const x = quien === 'abuela' ? abuela(u, pose, expr) : { vb: '40 110 320 320', g: nieto(u, quien) };
  const etiqueta = alt ? `role="img" aria-label="${alt}"` : 'aria-hidden="true"';
  return `<span class="masc masc-${quien}${quien === 'abuela' ? ` pose-${pose}` : ''} ${cls}" ${etiqueta}>`
    + `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x.vb}" focusable="false">${defs(u)}<g filter="url(#st${u})">${x.g}</g></svg></span>`;
}
