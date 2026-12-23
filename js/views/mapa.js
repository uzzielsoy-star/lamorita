// Mapa de clientes: Leaflet + OpenStreetMap en la app publicada; en la vista previa, un esquema sin calles.
import { S } from '../store.js';
import { esc, money, hace, fmtDist, distancia, ubicacionActual, fmtNum } from '../util.js';
import { estadoInfo } from './clientes.js';

const COLOR = { toca: '#C0392B', pronto: '#B7791F', aldia: '#2F855A', perdida: '#8C8494', nueva: '#8C8494' };
const leyenda = () => `<div class="mapa-ley">${['toca', 'pronto', 'aldia', 'perdida'].map(k => `<span><i style="background:${COLOR[k]}"></i>${esc(estadoInfo(k).label)}</span>`).join('')}</div>`;
const fichaHtml = x => `<div class="mapa-ficha">
  <b>${esc(x.c.nombre)}</b>
  <small>${esc(estadoInfo(x.estado).label)}${x.s?.ultimo ? `, última visita ${esc(hace(x.s.ultimo.fecha))}${x.s.ultimo.ajeno ? '' : ` (${money(x.s.ultimo.total)})`}` : ''}${S.miUbicacion ? `, a ${fmtDist(distancia(S.miUbicacion, x.c))}` : ''}</small>
  <span class="mapa-btns"><button class="btn primary sm" data-mapa="vender" data-id="${esc(x.c.id)}">Vender</button><button class="btn soft sm" data-mapa="ver" data-id="${esc(x.c.id)}">Ver cliente</button></span>
</div>`;

let leafletP = null;
function cargarLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  leafletP ||= new Promise((res, rej) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'vendor/leaflet.css';
    document.head.appendChild(css);
    const sc = document.createElement('script');
    sc.src = 'vendor/leaflet.js';
    sc.onload = () => res(window.L);
    sc.onerror = () => { leafletP = null; rej(new Error('No se pudo cargar el mapa. Revisa tu señal.')); };
    document.head.appendChild(sc);
  });
  return leafletP;
}

export function montarMapa(el, acciones) {
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-mapa]');
    if (!b) return;
    if (b.dataset.mapa === 'vender') acciones.onVender(b.dataset.id);
    if (b.dataset.mapa === 'ver') acciones.onVer(b.dataset.id);
  });
  return S.mode === 'demo' ? esquema(el) : leaflet(el);
}

function leaflet(el) {
  el.innerHTML = `<div class="mapa"><div class="mapa-canvas"></div><button type="button" class="btn soft sm mapa-yo">Dónde estoy</button></div>${leyenda()}`;
  const api = { el, pintar: () => {} };
  let map = null, capa = null, yo = null, pend = null, ajustado = false;
  cargarLeaflet().then(L => {
    map = L.map(el.querySelector('.mapa-canvas'), { zoomControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
    capa = L.layerGroup().addTo(map);
    map.setView([21.12, -101.62], 12);
    if (pend) api.pintar(pend);
  }).catch(e => { el.querySelector('.mapa').innerHTML = `<p class="muted pad">${esc(e.message)}</p>`; });
  api.pintar = puntos => {
    if (!map) { pend = puntos; return; }
    const L = window.L;
    capa.clearLayers();
    for (const x of puntos) {
      L.circleMarker([x.c.lat, x.c.lng], { radius: 9, color: '#fff', weight: 2, fillColor: COLOR[x.estado], fillOpacity: 1 })
        .bindPopup(fichaHtml(x), { minWidth: 220 }).addTo(capa);
    }
    if (puntos.length && !ajustado) { map.fitBounds(puntos.map(x => [x.c.lat, x.c.lng]), { padding: [30, 30], maxZoom: 15 }); ajustado = true; }
  };
  el.querySelector('.mapa-yo').addEventListener('click', () => {
    ubicacionActual().then(pos => {
      S.miUbicacion = pos;
      if (!map) return;
      const L = window.L;
      if (yo) yo.remove();
      yo = L.circleMarker([pos.lat, pos.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#1E66D0', fillOpacity: 1 }).addTo(map).bindTooltip('Tú');
      map.setView([pos.lat, pos.lng], 15);
    }).catch(e => alertaSuave(el, e.message));
  });
  return api;
}

function alertaSuave(el, msg) {
  let p = el.querySelector('.mapa-msg');
  if (!p) { p = document.createElement('p'); p.className = 'mapa-msg muted small'; el.appendChild(p); }
  p.textContent = msg;
}

// Vista previa: el visor no deja cargar mapas de internet, así que se dibujan las tiendas en su posición real, sin calles.
function esquema(el) {
  el.innerHTML = `<div class="mapa esquema"><svg role="img" aria-label="Tiendas según su ubicación"></svg></div>${leyenda()}<div class="mapa-sel"></div>
    <p class="muted small">Vista previa: las tiendas están en su posición real pero sin calles; las huecas quedan más lejos de lo que se ve. En la app publicada aparecen sobre el mapa de la ciudad.</p>`;
  const svg = el.querySelector('svg');
  const sel = el.querySelector('.mapa-sel');
  let puntos = [], activo = null;
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H || !puntos.length) { svg.innerHTML = ''; return; }
    // Encuadre en donde están casi todas las tiendas; las muy lejanas se dibujan en la orilla, huecas.
    const cuantil = (arr, f) => { const s = [...arr].sort((a, b) => a - b); const i = (s.length - 1) * f, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
    const limites = arr => {
      const q1 = cuantil(arr, 0.25), q3 = cuantil(arr, 0.75), r = Math.max(q3 - q1, 0.004);
      const dentro = arr.filter(v => v >= q1 - 3 * r && v <= q3 + 3 * r);
      return [Math.min(...dentro), Math.max(...dentro)];
    };
    const [la0, la1] = limites(puntos.map(x => x.c.lat)), [ln0, ln1] = limites(puntos.map(x => x.c.lng));
    const k = Math.cos((((la0 + la1) / 2) * Math.PI) / 180);
    const x0 = ln0 * k, x1 = ln1 * k, y0 = la0, y1 = la1;
    const pad = 26;
    const esc_ = Math.min((W - pad * 2) / Math.max(x1 - x0, 1e-4), (H - pad * 2) / Math.max(y1 - y0, 1e-4));
    const ox = (W - (x1 - x0) * esc_) / 2, oy = (H - (y1 - y0) * esc_) / 2;
    const px = x => {
      const fuera = x.c.lat < la0 || x.c.lat > la1 || x.c.lng < ln0 || x.c.lng > ln1;
      const lat = Math.min(la1, Math.max(la0, x.c.lat)), lng = Math.min(ln1, Math.max(ln0, x.c.lng));
      return { x: Math.min(W - 10, Math.max(10, ox + (lng * k - x0) * esc_)), y: Math.min(H - 10, Math.max(10, oy + (y1 - lat) * esc_)), fuera };
    };
    // barra de escala: 1 km en grados de latitud
    const kmPx = esc_ * (1 / 111.32);
    let km = 1;
    while (kmPx * km < 50) km *= 2;
    while (kmPx * km > 160 && km > 0.25) km /= 2;
    const orden = [...puntos].sort((a, b) => (a.estado === 'toca') - (b.estado === 'toca'));
    svg.innerHTML = `<rect x="0" y="0" width="${W}" height="${H}" class="esq-fondo"/>
      ${orden.map(x => { const p = px(x); return `<g class="esq-p${activo === x.c.id ? ' on' : ''}" data-id="${esc(x.c.id)}" tabindex="0" role="button" aria-label="${esc(x.c.nombre)}">
        <circle cx="${p.x}" cy="${p.y}" r="16" fill="transparent"/>
        <circle cx="${p.x}" cy="${p.y}" r="${activo === x.c.id ? 10 : 7}" fill="${p.fuera ? 'var(--card)' : COLOR[x.estado]}" stroke="${p.fuera ? COLOR[x.estado] : 'var(--card)'}" stroke-width="${p.fuera ? 3 : 2}"/></g>`; }).join('')}
      <g class="esq-escala" transform="translate(${W - pad - kmPx * km},${H - 12})"><path d="M0 0h${kmPx * km}" /><text x="${(kmPx * km) / 2}" y="-6" text-anchor="middle">${fmtNum(km, 2)} km</text></g>`;
  };
  const ro = new ResizeObserver(draw);
  ro.observe(svg);
  svg.addEventListener('click', e => {
    const g = e.target.closest('[data-id]');
    if (!g) return;
    activo = g.dataset.id;
    const x = puntos.find(p => p.c.id === activo);
    sel.innerHTML = x ? fichaHtml(x) : '';
    draw();
  });
  return { el, pintar: p => { puntos = p; draw(); if (activo) { const x = puntos.find(q => q.c.id === activo); sel.innerHTML = x ? fichaHtml(x) : ''; } } };
}
