# La Morita: app de ventas, tiendas y cocina

App web instalable (como la de "finanzas"): Firebase guarda los datos y GitHub Pages la publica. Funciona sin señal y sube los cambios cuando vuelve el internet. El plan gratis de Firebase alcanza de sobra.

## Publicarla (una sola vez, unos 20 minutos)

1. **Proyecto de Firebase.** Entra a console.firebase.google.com y crea un proyecto llamado "La Morita" (Analytics no hace falta).
2. **Inicio de sesión.** Compilación > Authentication > Comenzar > Google > Habilitar > Guardar.
3. **Base de datos.** Compilación > Firestore Database > Crear base de datos > modo de producción > ubicación `nam5` > Crear.
4. **Reglas.** En Firestore > Reglas, borra lo que hay y pega todo el archivo `firestore.rules`. En la línea del correo deja el tuyo (viene `uzzielsoy@gmail.com`; si algún día cambias de cuenta, cámbialo aquí). Publicar.
5. **Configuración.** Engrane > Configuración del proyecto > Tus apps > ícono web `</>` > nombre "La Morita" > Registrar. Copia los valores de `firebaseConfig` y pégalos en `js/config.js`.
6. **GitHub.** Crea un repositorio público llamado `lamorita`, sube todos los archivos de esta carpeta (respetando las carpetas `css`, `js`, `vendor`, `icons`) y en Settings > Pages elige "Deploy from a branch", rama `main`, carpeta `/ (root)`. En un par de minutos queda en `https://TU-USUARIO.github.io/lamorita/`.
7. **Dominio autorizado.** En Firebase > Authentication > Configuración > Dominios autorizados > Agregar dominio: `TU-USUARIO.github.io`.
8. **Tus datos.** Abre la app, entra con Google y ve a Más > Ajustes y respaldo > Importar datos. Elige `lamorita-datos.json` (el archivo que viene aparte). Al terminar la app se recarga con tus 735 ventas desde 2023, clientes, productos, compras e insumos.
9. **Equipo.** En Más > Equipo revisa a cada persona: correo de Google y qué puede hacer (Vende, Cocina, Administra). Cada quien entra con su cuenta; si alguien no está en Equipo, no ve nada.
10. **Instalarla.** En el celular, abre el enlace en Chrome > menú ⋮ > "Instalar app" o "Agregar a pantalla principal".

**No subas `lamorita-datos.json` a GitHub:** el repositorio es público y ese archivo trae datos de tus clientes. Se importa desde la app y ya.

La primera vez que cada persona entra le sale una **guía de primeros pasos** según lo que puede hacer (administración, ventas o cocina). Se puede volver a ver en Más > Guía de primeros pasos.

## Qué hace cada quien

- **Administra:** todo. Panel con reparto y comisiones, sueldos por pagar, compras, productos y recetas, equipo y ajustes.
- **Vende:** registra ventas a su nombre, ve solo las suyas, sus clientes por resurtir y su pago en "Mi semana".
- **Cocina:** ve los pedidos por preparar y los marca como listos, anota horneadas, compras e insumos, y ve su parte del sueldo.

## Vendedores: solo comisión o sueldo + comisión

En Más > Equipo, al marcar "Vende", eliges cómo se le paga: **Solo comisión** o **Sueldo + comisión** (sueldo fijo por semana, aunque no venda). La comisión es un % de la **ganancia** de lo que vende (venta menos costo de producto); la general es 28%, el 40% del 70%, como en tu hoja. Cada vendedor puede tener la suya. Los cambios cuentan **a partir de la fecha** que pongas: las semanas anteriores se quedan como estaban.

Los pagos se registran por persona (o a todos juntos) y cada quien ve en "Mi semana" lo que lleva y lo que se le debe. En el Panel, "¿Cuánto deja cada vendedor?" compara lo que vende contra lo que se le paga.

## Ruta del día

En Clientes > Ruta salen las tiendas que toca resurtir (o también las de "pronto"), ordenadas para dar la vuelta más corta desde donde estás. "Abrir en Google Maps" arma la ruta completa con todas las paradas (de 10 en 10). En cada parada: Vender, Llegar, Avisar por WhatsApp (mensaje ya escrito con lo que llevó la vez pasada) y "Hoy no" para quitarla del día. Las tiendas a las que ya les vendiste hoy salen como visitadas.

## Plan de la semana (Cocina)

Estima cuántas tandas de cada receta hacer en los próximos 7 días: los pedidos por entregar, lo que suelen llevar las tiendas que tocan resurtir (promedio de sus últimas 3 compras) y el menudeo de las últimas 4 semanas. Las tiendas que llevan más del doble de su frecuencia sin comprar cuentan a medias.

## Impresora de tickets

Más > Impresora de tickets (cada teléfono guarda la suya). Tres formas:
- **Bluetooth:** Chrome en Android se conecta directo a la impresora (la primera vez la eliges de la lista). Funciona con la mayoría de impresoras térmicas Bluetooth de 58 y 80 mm (ESC/POS).
- **App RawBT:** si tu impresora no aparece en la lista (Bluetooth "clásico"), instala RawBT de Play Store, vincula ahí la impresora y la app le manda los tickets.
- **Del sistema:** la impresión normal del teléfono o la computadora.
Arriba sale el logo en blanco y negro: si no subes uno, se imprime "lamorita" con la letra de la app. El administrador lo cambia en la misma pantalla (mejor un logo oscuro sobre fondo blanco) y queda para todo el equipo; cada teléfono puede apagarlo. En iPhone ningún navegador permite Bluetooth; ahí solo funciona "Del sistema". En cada venta, el botón Imprimir saca el ticket (sin acentos, porque casi todas las térmicas los imprimen mal).

## La abuela y sus nietos
- **¿Cómo nos fue?**: la semana pasada contada por la abuela, en pantallas tipo historia (toca a la derecha para avanzar, a la izquierda para regresar, deja el dedo para pausar). Sale sola una vez por semana al entrar; también está en Panel, Mi semana y Cocina.
- Cada quien ve lo suyo: el admin la venta, el reparto, lo más pedido y lo pendiente; el vendedor lo que vendió, su mejor tienda y lo que ganó; la cocina las tandas horneadas, los kilos que salieron, su parte y el plan de los próximos días. Al final se puede compartir por WhatsApp.
- Avisos con la abuela al guardar una venta, una horneada, un cobro o una consignación; confeti cuando alcanzas la venta de la semana pasada o es la mejor semana del año.
- Los números grandes cuentan hacia arriba. Si el teléfono tiene "reducir movimiento", no hay animaciones.
- Los personajes salen de los SVG de la carpeta personajes del proyecto (js/mascota.js).

## Compras, insumos y recetas

- **Compras** (Más > Compras): cada compra lleva renglones. Un renglón de **ingrediente** (insumo, cantidad y lo que pagaste) sube el inventario y guarda el precio por kilo; un renglón de **otro gasto** (bolsas, gas, gasolina…) solo cuenta como gasto. Puedes tomarle foto al ticket.
- **Recetas** (Más > Productos y precios): una tanda usa ciertos ingredientes y rinde ciertos gramos de galleta. Vienen cargadas las de tu hoja MATERIA PRIMA PRECIOS: la de canela rinde unos 1.7 kg y la de nuez unos 2 kg (1 kg de harina cada una).
- **Por preparar** (Cocina): con los pedidos por entregar, la app dice cuántos kilos y cuántas tandas de cada receta se necesitan.
- **Horneadas** (Cocina): se anota la receta y cuántas tandas (se pueden medias); se restan solos sus ingredientes. Luego, si quieres, anotas cómo se empacó (bolsas, medios kilos, kilos); "Según los pedidos" lo llena con lo que piden. Con eso la app estima cuántas galletas hay listas. Si haces bolsitas de nuez, agrégalas como producto con la receta de nuez para que salgan ahí.
- **Insumos**: suben con compras y bajan con horneadas. Si algo no cuadra (se tiró, se usó para otra cosa), toca el insumo y escribe cuánto hay de verdad: queda como "conteo". Ponle a cada uno "avisar cuando quede" y la app arma la lista para comprar.
- **Costo de cada producto**: con la receta, el peso y el empaque, la app calcula el costo con tus últimas compras y te avisa si cambió.

## Las cuentas

- Semana: como `WEEKNUM` de Sheets (empieza en domingo). Solo cuentan las ventas con estatus Vendido.
- Ganancia = venta − costo de producto (el costo que tenía el producto al momento de vender).
- Sueldos = 70% de la ganancia; de eso, 60% para cocina y 40% para vendedores (como en tu hoja CALCULAR).
- Cocina = 42% de la ganancia de todas las ventas de la semana.
- Cada vendedor = 28% de la ganancia de lo que él vendió (o el % que le pongas en Equipo) + su sueldo fijo, si tiene. Sumados dan la columna "Vendedores" de tu hoja.
- Negocio = 30% de la ganancia, menos los sueldos fijos que tengas.
- Las ventas a crédito cuentan para sueldos hasta que se cobran, en la semana del cobro.
- Todo se cambia en Más > Ajustes y en Más > Equipo.

## Mantenimiento

- **Respaldo:** Más > Ajustes > Respaldo completo, una vez al mes. El de "Ventas para Excel" abre en Sheets.
- **Cierre de año:** en enero, Más > Ajustes > Cerrar 2026. Las ventas quedan en un archivo de solo lectura y la app gasta menos lecturas del plan gratis.
- **Si cambias archivos:** en `sw.js` súbele el número a `lamorita-v2` (por ejemplo `lamorita-v3`) para que los teléfonos tomen la versión nueva.

## Archivos

- `index.html`, `css/app.css`: pantalla y estilos.
- `js/app.js`: pestañas, rutas y permisos. `js/store.js`: datos, reparto, comisiones, importar y respaldar.
- `js/views/`: Ventas, venta y nota (`pedido.js`), Clientes y mapa, Panel y Mi semana, Cocina (horneadas e insumos), Más (productos, recetas, compras, equipo, pagos, ajustes).
- `js/backend-firebase.js`: conexión con Firebase. `js/config.js`: tu configuración.
- `js/main-demo.js` y `js/backend-local.js`: solo para la vista previa sin internet.
- `vendor/`: Firebase 13.4 y Leaflet 1.9.4 (mapa con OpenStreetMap), incluidos para no depender de otros sitios.
- `firestore.rules`: quién puede leer y escribir qué.
