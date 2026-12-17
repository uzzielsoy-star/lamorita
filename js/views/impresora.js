// Impresora de tickets: elegir cómo se imprime, conectar y probar. Se guarda en cada teléfono.
import { S, guardarConfig } from '../store.js';
import { esc, lsGet } from '../util.js';
import { openSheet, onAct, toast, seg, bindSeg } from '../ui.js';
import { ic } from '../icons.js';
import {
  ajustesImpresora, guardarAjustesImpresora, hayBluetooth, conectarImpresora, imprimirTicket, renglonesTicket, textoTicket, pedidoDePrueba,
  logoBits, prepararLogo, PUNTOS,
} from '../ticket.js';

// Vista del ticket como sale en papel, con el logo en blanco y negro.
function htmlTicket(p, ancho, conLogo) {
  return `<div class="ticket-prev w${ancho}">${conLogo ? '<img class="t-logo" alt="Logo" hidden>' : ''}<pre>${esc(textoTicket(renglonesTicket(p, ancho, { conLogo }), ancho))}</pre></div>`;
}
async function pintarLogo(root, ancho) {
  const img = root.querySelector('.t-logo');
  if (!img) return;
  try {
    const b = await logoBits(ancho);
    const pre = root.querySelector('.ticket-prev pre');
    img.src = b.url;
    img.style.width = `${(pre.offsetWidth * b.w) / PUNTOS[ancho]}px`;
    img.hidden = false;
  } catch { img.remove(); }
}

const MODOS = {
  bluetooth: 'La app se conecta sola a la impresora por Bluetooth. Funciona en Chrome de Android (y en computadora). La primera vez eliges la impresora de la lista.',
  rawbt: 'Para impresoras que no aparecen en la lista de Bluetooth. Instala gratis "RawBT" de Play Store, vincula ahí la impresora y la app le manda cada ticket.',
  sistema: 'Usa la impresión normal del teléfono o la computadora. Sirve si tu impresora ya está instalada como impresora del sistema.',
};

export const impresoraLista = () => !!lsGet('lm-impresora');

export function abrirImpresora({ alListo } = {}) {
  const a = ajustesImpresora();
  const st = { modo: a.modo, ancho: +a.ancho, copias: +a.copias || 1, logo: a.logo !== false ? 'si' : 'no' };
  if (st.modo === 'bluetooth' && !hayBluetooth() && /Android/i.test(navigator.userAgent)) st.modo = 'rawbt';
  const s = openSheet({ title: 'Impresora de tickets', cls: 'tall' });
  function render() {
    const nombre = ajustesImpresora().nombre;
    s.body.innerHTML = `<form class="form">
      <div class="fv-row"><span class="fv-label">Cómo imprimir</span>${seg('modo', [['bluetooth', 'Bluetooth'], ['rawbt', 'App RawBT'], ['sistema', 'Del sistema']], st.modo, 'wrap')}</div>
      <p class="muted small">${esc(MODOS[st.modo])}</p>
      ${st.modo === 'bluetooth' ? `<div class="imp-estado">${ic('print')}<span class="row-main">${nombre ? `${esc(nombre)}<small>Última impresora usada</small>` : 'Sin impresora todavía<small>Préndela y acércala al teléfono</small>'}</span>
        <button type="button" class="btn soft sm" data-act="conectar">${nombre ? 'Cambiar' : 'Conectar'}</button></div>
        ${!hayBluetooth() ? `<p class="det-linea alerta">${ic('alert')} Este navegador no tiene Bluetooth${/iPhone|iPad/i.test(navigator.userAgent) ? ' (en iPhone ningún navegador lo permite)' : ''}. Usa Chrome en Android o elige otra forma.</p>` : ''}` : ''}
      <div class="fv-row"><span class="fv-label">Ancho del papel</span>${seg('ancho', [['58', '58 mm'], ['80', '80 mm']], String(st.ancho))}</div>
      <div class="fv-row"><span class="fv-label">Copias</span>${seg('copias', [['1', '1'], ['2', '2 (tienda y tú)']], String(st.copias))}</div>
      <div class="fv-row"><span class="fv-label">Logo arriba</span>${seg('logo', [['si', 'Sí'], ['no', 'No']], st.logo)}</div>
      ${st.logo === 'si' && S.me?.admin ? `<div class="imp-estado">${ic('image')}<span class="row-main">${S.config.logoTicket ? 'Tu logo<small>Se imprime en blanco y negro</small>' : 'Logo de lamorita<small>Si quieres otro, sube el tuyo: mejor oscuro sobre fondo blanco</small>'}</span>
        <label class="btn soft sm">${S.config.logoTicket ? 'Cambiar' : 'Subir logo'}<input type="file" accept="image/*" id="imp-logo" hidden></label>
        ${S.config.logoTicket ? '<button type="button" class="btn ghost sm" data-act="quitarLogo">Quitar</button>' : ''}</div>` : ''}
      <span class="fv-label">Así sale el ticket</span>
      ${htmlTicket(pedidoDePrueba(), st.ancho, st.logo === 'si')}
      <p class="muted small">Sin acentos a propósito: casi todas las impresoras térmicas los imprimen mal.</p>
    </form>`;
    pintarLogo(s.body, st.ancho);
    s.setFoot(`<button class="btn soft block" data-act="prueba">${ic('print')} Imprimir prueba</button><button class="btn primary block" data-act="ok">Guardar</button>`);
  }
  const guardar = () => guardarAjustesImpresora({ modo: st.modo, ancho: st.ancho, copias: st.copias, logo: st.logo === 'si' });
  bindSeg(s.el, (n, v) => { st[n] = n === 'modo' || n === 'logo' ? v : +v; render(); });
  s.el.addEventListener('change', async e => {
    if (e.target.id !== 'imp-logo' || !e.target.files[0]) return;
    try {
      const url = await prepararLogo(e.target.files[0]);
      await guardarConfig({ logoTicket: url });
      S.config = { ...S.config, logoTicket: url };
      toast('Logo guardado para todo el equipo.');
      render();
    } catch (err) { toast(err.message, { tono: 'bad' }); }
  });
  onAct(s.el, {
    conectar: async () => {
      guardar();
      try { const d = await conectarImpresora({ nueva: true }); toast(`Conectada: ${d.name || 'impresora'}.`); render(); }
      catch (e) { toast(e.name === 'NotFoundError' ? 'No elegiste impresora.' : e.message, { tono: 'bad' }); }
    },
    prueba: async () => {
      guardar();
      if (S.mode === 'demo') { toast('En la vista previa no se puede imprimir; en tu app sí.'); return; }
      try { await imprimirTicket(pedidoDePrueba()); toast('Ticket de prueba enviado.'); render(); }
      catch (e) { toast(e.message, { tono: 'bad', ms: 7000 }); }
    },
    quitarLogo: async () => { await guardarConfig({ logoTicket: '' }); S.config = { ...S.config, logoTicket: '' }; render(); },
    ok: () => { guardar(); s.close(); toast('Impresora guardada.'); alListo?.(); },
  });
  render();
}

// Botón "Imprimir" de una venta: la primera vez pide elegir la impresora.
export async function imprimirVenta(p) {
  if (S.mode === 'demo') { verTicket(p); return; }
  if (!impresoraLista()) { abrirImpresora({ alListo: () => imprimirVenta(p) }); return; }
  try { await imprimirTicket(p); toast('Ticket enviado a la impresora.'); }
  catch (e) { toast(e.message, { tono: 'bad', ms: 7000, accion: 'Impresora', onAccion: () => abrirImpresora() }); }
}

function verTicket(p) {
  const a = ajustesImpresora();
  const s = openSheet({ title: 'Ticket' });
  s.body.innerHTML = `${htmlTicket(p, +a.ancho, a.logo !== false)}
    <p class="muted small">Así sale en la impresora térmica. En la vista previa no se puede imprimir; en tu app se manda por Bluetooth.</p>`;
  pintarLogo(s.body, +a.ancho);
  s.setFoot(`<button class="btn soft block" data-act="cfg">${ic('gear')} Impresora</button>`);
  onAct(s.el, { cfg: () => { s.close(); setTimeout(() => abrirImpresora(), 240); } });
}
