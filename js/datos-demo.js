// Datos inventados para la vista previa: estas personas, tiendas, precios, recetas y ventas no existen.
// Se calculan respecto al día de hoy, así siempre hay tiendas por resurtir, pedidos por entregar y ventas de la semana.
import { toLocalIso, semanaDe, semanasDelAnio } from './util.js';

const persona = (id, nombre, p) => ({ email: `${id}@ejemplo.com`, nombre, admin: false, vende: true, cocina: false, miembroId: `demo-${id}`, ...p });
export const ROLES_DEMO = {
  admin: { etiqueta: 'Administrador (Ana)', me: persona('ana', 'Ana Ruiz', { admin: true }) },
  vendedor: { etiqueta: 'Vendedor (Beto)', me: persona('beto', 'Beto Salas', {}) },
  cocina: { etiqueta: 'Cocina y ventas (Carmen)', me: persona('carmen', 'Carmen Luna', { cocina: true }) },
};

// Siempre los mismos números "al azar", para que todos vean la misma vista previa.
function azar(a) {
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRODUCTOS = [
  ['p100', 'lamorita 100 g', 'canela', 100, 6, 24, 18, 'r-canela', 1.5],
  ['p500', 'lamorita 500 g', 'canela', 500, 27, 90, 75, 'r-canela', 3],
  ['pkilo', 'lamorita kilo', 'canela', 1000, 50, 170, 140, 'r-canela', 5],
  ['n100', 'Beso de nuez 100 g', 'nuez', 100, 9, 32, 25, 'r-nuez', 1.5],
  ['nkilo', 'Beso de nuez kilo', 'nuez', 1000, 75, 210, 180, 'r-nuez', 5],
];
const INSUMOS = [
  ['i-harina', 'Harina', 'kg', 22, 5, 20], ['i-azucar', 'Azúcar', 'kg', 9, 3, 30], ['i-manteca', 'Manteca vegetal', 'kg', 8, 3, 50],
  ['i-canela', 'Canela', 'kg', 0.4, 0.5, 400], ['i-nuez', 'Nuez', 'kg', 3, 1, 250], ['i-esencia', 'Esencia de vainilla', 'litro', 0.8, 0.3, 120],
];
// nombre, calle, cada cuántos días compra, hace cuántos días compró, quién la surte casi siempre, pedido usual
const TIENDAS = [
  ['Abarrotes El Girasol', 'Calle Ejemplo 12', 7, 8, 'beto', { p100: 10 }],
  ['Miscelánea La Estrella', 'Calle Ejemplo 48', 10, 12, 'ana', { p100: 12, p500: 2 }],
  ['Cafetería Aurora', 'Av. Inventada 230', 14, 15, 'beto', { p100: 8, n100: 6 }],
  ['Papelería Arcoíris', 'Calle Muestra 7', 14, 11, 'ana', { p100: 6 }],
  ['Mini súper Palmeras', 'Av. Inventada 501', 7, 3, 'beto', { p100: 20 }],
  ['Cremería Los Pinos', 'Calle Prueba 90', 10, 2, 'ana', { p500: 4, pkilo: 1 }],
  ['Tortillería La Espiga', 'Calle Prueba 15', 12, 14, 'beto', { p100: 10 }],
  ['Farmacia Bienestar', 'Calle Muestra 33', 14, 6, 'ana', { p100: 8 }],
  ['Gimnasio Titán', 'Av. Ficticia 118', 21, 10, 'beto', { n100: 10 }],
  ['Estética Magnolia', 'Calle Muestra 61', 21, 27, 'carmen', { p100: 5 }],
  ['Lonchería El Reloj', 'Av. Ficticia 72', 9, 7, 'beto', { p100: 10, n100: 4 }],
  ['Dulcería Pirulí', 'Calle Ejemplo 150', 10, 4, 'ana', { p100: 15, n100: 10 }],
  ['Ferretería El Tornillo', 'Calle Prueba 4', 15, 85, 'ana', { p100: 6 }],
  ['Abarrotes Villa Nueva', 'Av. Inventada 77', 14, 96, 'beto', { p100: 8 }],
];

export function datosDemo(hoy = new Date()) {
  const r = azar(2027);
  const entre = (a, b) => Math.floor(a + r() * (b - a + 1));
  const f = (dias, hora = entre(9, 18), min = entre(0, 59)) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - dias, hora, min);
    return toLocalIso(d > hoy ? new Date(hoy.getTime() - 6e5) : d);
  };
  const dia = (dias, h) => f(dias, h).slice(0, 10);
  const largo = Math.floor((hoy - new Date(hoy.getFullYear() - 1, 0, 1)) / 864e5); // desde el 1 de enero del año pasado
  const prod = new Map(PRODUCTOS.map(([id, , , , costo, menudeo, mayoreo]) => [id, { costo, MENUDEO: menudeo, MAYOREO: mayoreo }]));

  const equipo = Object.values(ROLES_DEMO).map(({ me }) => ({
    id: me.miembroId, nombre: me.nombre, correo: me.email, admin: me.admin, vende: me.vende, cocina: me.cocina, activo: true, esquema: 'comision',
  }));
  const productos = PRODUCTOS.map(([id, nombre, sabor, gramos, costo, menudeo, mayoreo, recetaId, empaque], k) => ({
    id, nombre, sabor, gramos, costo, precios: { MENUDEO: menudeo, MAYOREO: mayoreo }, recetaId, empaque, descripcion: '', activo: true, orden: k + 1,
  }));
  const insumos = INSUMOS.map(([id, nombre, unidad, cantidad, minimo, costoUnitario]) => ({ id, nombre, unidad, cantidad, minimo, costoUnitario }));
  const recetas = [
    { id: 'r-canela', nombre: 'Masa de canela', rindeGramos: 2000, otrosPorTanda: 10, ingredientes: [['i-harina', 1.2], ['i-azucar', 0.5], ['i-manteca', 0.6], ['i-canela', 0.05]].map(([insumoId, cantidad]) => ({ insumoId, cantidad })) },
    { id: 'r-nuez', nombre: 'Masa de nuez', rindeGramos: 2000, otrosPorTanda: 10, ingredientes: [['i-harina', 1.1], ['i-azucar', 0.5], ['i-manteca', 0.6], ['i-nuez', 0.4], ['i-esencia', 0.02]].map(([insumoId, cantidad]) => ({ insumoId, cantidad })) },
  ];
  const clientes = TIENDAS.map(([nombre, direccion], k) => ({
    id: `t${k + 1}`, nombre, direccion, whatsapp: k % 2 ? '' : `47700001${String(k + 10)}`, correo: '',
    lat: +(21.121 + (r() - 0.5) * 0.05).toFixed(5), lng: +(-101.683 + (r() - 0.5) * 0.06).toFixed(5),
    tipoPrecio: 'MAYOREO', generico: false, activo: true, registrado: dia(largo), notas: '',
  }));
  clientes.push({ id: 'g-men', nombre: 'Menudeo general', tipoPrecio: 'MENUDEO', generico: true, activo: true }, { id: 'g-may', nombre: 'Mayoreo general', tipoPrecio: 'MAYOREO', generico: true, activo: true });

  const pedidos = [];
  const vender = (clienteId, quien, fecha, tipo, cants, extra = {}) => {
    const items = Object.entries(cants).filter(([, n]) => n > 0).map(([productoId, cant]) => ({ productoId, tipo, cant, precio: prod.get(productoId)[tipo], precioLista: prod.get(productoId)[tipo], costo: prod.get(productoId).costo }));
    pedidos.push({
      id: `${String(pedidos.length + 1).padStart(4, '0')}demo`, fecha, registrado: fecha, clienteId, vendedorId: `demo-${quien}`, pago: 'EFECTIVO', estatus: 'VENDIDO', cobrado: true, comentario: '', items,
      total: items.reduce((a, i) => a + i.cant * i.precio, 0), costoTotal: items.reduce((a, i) => a + i.cant * i.costo, 0), ...extra,
    });
  };
  const personas = ['ana', 'beto', 'carmen'];
  TIENDAS.forEach(([, , cada, hace, quien, usual], k) => {
    for (let d = hace; d < largo; d += Math.max(3, cada + entre(-2, 2))) {
      if (d > 365 && r() < 0.25) continue; // hace un año se vendía un poco menos
      const cants = Object.fromEntries(Object.entries(usual).map(([id, n]) => [id, r() < 0.55 ? n : Math.max(1, n + entre(-3, 4))]));
      vender(`t${k + 1}`, r() < 0.8 ? quien : personas[entre(0, 2)], f(d), 'MAYOREO', cants);
    }
  });
  for (let d = 1; d < largo; d += entre(2, 5)) vender('g-men', personas[entre(0, 2)], f(d), 'MENUDEO', { [['p100', 'p500', 'pkilo', 'n100', 'nkilo'][entre(0, 4)]]: entre(1, 3) });
  for (let d = 5; d < largo; d += entre(9, 16)) vender('g-may', personas[entre(0, 1)], f(d), 'MAYOREO', { p100: entre(10, 30), pkilo: entre(0, 2) });
  vender('g-men', 'beto', f(0), 'MENUDEO', { p500: 1 });
  // lo que sigue pendiente
  vender('t9', 'beto', f(9), 'MAYOREO', { p100: 10 }, { estatus: 'CONSIGNACIÓN' });
  vender('t4', 'ana', f(18), 'MAYOREO', { p100: 8, n100: 4 }, { estatus: 'CONSIGNACIÓN' });
  vender('t8', 'beto', f(6), 'MAYOREO', { p100: 12 }, { pago: 'CRÉDITO', cobrado: false });
  vender('g-men', 'ana', f(1), 'MENUDEO', { pkilo: 2 }, { estatus: 'POR ENTREGAR', entrega: dia(-1, 12), comentario: 'Pedido de Facebook' });
  vender('t12', 'beto', f(1), 'MAYOREO', { p100: 20, n100: 10 }, { estatus: 'POR ENTREGAR', entrega: dia(-2, 12) });
  // una entrega futura no se recorta a "hoy"
  pedidos.filter(p => p.entrega).forEach((p, k) => { p.entrega = toLocalIso(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + k + 1, 12)).slice(0, 10); });

  // sueldos: todo pagado menos las dos últimas semanas cerradas
  const pagos = [];
  let { anio, sem } = semanaDe(toLocalIso(hoy));
  for (let k = 0; k < 64; k++) {
    sem--;
    if (sem < 1) { anio--; sem = semanasDelAnio(anio); }
    if (k >= 2) pagos.push({ id: `pago-${anio}-${sem}`, anio, semanas: [sem], fecha: dia((k - 1) * 7), nota: '' });
  }
  const listas = [
    ['Bodega El Molino', [['i-harina', 40, 800], ['i-azucar', 15, 450]]], ['Mercado Central', [['i-manteca', 20, 1000], ['i-esencia', 1, 120]]],
    ['Semillas La Huerta', [['i-nuez', 4, 1000], ['i-canela', 1, 400]]], ['Empaques Ejemplo', [['', 1, 520]]],
  ];
  const compras = [];
  for (let d = 4, k = 0; d < Math.min(largo, 365); d += 7, k++) {
    const [proveedor, ls] = listas[k % listas.length];
    const lineas = ls.map(([insumoId, cantidad, total]) => (insumoId ? { insumoId, cantidad, total } : { concepto: 'Bolsas y etiquetas', categoria: 'empaque', total }));
    compras.push({
      id: `compra${k + 1}`, fecha: dia(d), proveedor, nota: '', lineas, total: lineas.reduce((a, l) => a + l.total, 0),
      concepto: lineas.map(l => l.concepto || INSUMOS.find(x => x[0] === l.insumoId)[1]).join(', '),
    });
  }
  const produccion = [[1, 'r-canela', 6, { p100: 70, p500: 3, pkilo: 3 }], [5, 'r-nuez', 3, { n100: 48, nkilo: 1 }], [9, 'r-canela', 7, { p100: 90, p500: 5, pkilo: 2 }], [15, 'r-canela', 7, { p100: 90, p500: 5, pkilo: 2 }]]
    .map(([d, recetaId, tandas, emp], k) => ({ id: `horn${k + 1}`, fecha: dia(d), recetaId, tandas, rindeGramos: 2000, empaque: Object.entries(emp).map(([productoId, cant]) => ({ productoId, cant })), nota: '', usado: {}, por: 'carmen@ejemplo.com' }));

  return {
    formato: 'lamorita-app', version: 1, generado: toLocalIso(hoy), config: { negocio: 'La Morita', pctSueldos: 0.7, pctVendedores: 0.4, diasResurtir: 7, pagosDesde: hoy.getFullYear() - (hoy.getMonth() < 2 ? 1 : 0) },
    equipo, productos, clientes, pedidos, compras, insumos, pagos, produccion, recetas,
  };
}
