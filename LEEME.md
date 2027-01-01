# La Morita: app de ventas, tiendas y cocina

App web instalable (como la de "finanzas"): Firebase guarda los datos y GitHub Pages la publica. Funciona sin señal y sube los cambios cuando vuelve el internet. El plan gratis de Firebase alcanza de sobra.

## Publicarla (una sola vez, unos 20 minutos)

1. **Proyecto de Firebase.** Entra a console.firebase.google.com y crea un proyecto llamado "La Morita" (Analytics no hace falta).
2. **Inicio de sesión.** Compilación > Authentication > Comenzar > Google > Habilitar > Guardar.
3. **Base de datos.** Compilación > Firestore Database > Crear base de datos > modo de producción > ubicación `nam5` > Crear.
4. **Reglas.** En Firestore > Reglas, borra lo que hay y pega todo el archivo `firestore.rules`. En la línea del correo ya viene el del dueño; si algún día cambias de cuenta, cámbialo ahí. Publicar.
5. **Configuración.** Engrane > Configuración del proyecto > Tus apps > ícono web `</>` > nombre "La Morita" > Registrar. Copia los valores de `firebaseConfig` y pégalos en `js/config.js`.
6. **GitHub.** Crea un repositorio público llamado `lamorita`, sube todos los archivos de esta carpeta (respetando las carpetas `css`, `js`, `vendor`, `icons`) y en Settings > Pages elige "Deploy from a branch", rama `main`, carpeta `/ (root)`. En un par de minutos queda en `https://TU-USUARIO.github.io/lamorita/`.
7. **Dominio autorizado.** En Firebase > Authentication > Configuración > Dominios autorizados > Agregar dominio: `TU-USUARIO.github.io`.
8. **Tus datos.** Abre la app, entra con Google y ve a Más > Ajustes y respaldo > Importar datos. Elige `lamorita-datos.json` (el archivo que viene aparte). Al terminar la app se recarga con tus ventas, clientes, productos, recetas, compras e insumos. Se puede repetir con un archivo más nuevo: actualiza sin duplicar y deja abiertas las ventas del año pasado y todo lo pendiente.
9. **Equipo.** En Más > Equipo revisa a cada persona: correo de Google y qué puede hacer (Vende, Cocina, Administra). Cada quien entra con su cuenta; si alguien no está en Equipo, no ve nada.
10. **Instalarla.** En el celular, abre el enlace en Chrome > menú ⋮ > "Instalar app" o "Agregar a pantalla principal".

**No subas `lamorita-datos.json` a GitHub:** el repositorio es público y ese archivo trae datos de tus clientes. Se importa desde la app y ya. Por lo mismo, no escribas en estos archivos correos del equipo, recetas ni nombres de tiendas.

La primera vez que cada persona entra le sale una **guía de primeros pasos** según lo que puede hacer (administración, ventas o cocina). Se puede volver a ver en Más > Guía de primeros pasos.

## Qué hace cada quien

- **Administra:** todo. Hoy, Cuentas con reparto y comisiones, sueldos por pagar, compras, productos y recetas, equipo y ajustes.
- **Vende:** registra ventas a su nombre, ve solo las suyas, las tiendas que toca visitar y su pago en "Mi pago".
- **Cocina:** ve los pedidos por preparar y los marca como listos, anota horneadas, compras e insumos, y ve su parte del sueldo.

Abajo están las secciones y el botón Vender; arriba, en **Más** (las tres rayitas), están la cuenta, los productos, las compras, el equipo, la impresora y los ajustes.

## Anotar una venta

Botón "Vender" al centro de la barra. Todo está en una pantalla con lo más común ya puesto: la tienda más cercana, su precio y venta en efectivo. Lo normal es tocar cuántas bolsas (5, 10, 15, 20 o 30) y "Anotar venta". Arriba sale la galleta que más se vende y abajo las demás. Toca el número para escribir otra cantidad o un precio especial. "Cambiar" abre las tiendas en este orden: la más cercana, **General** (venta sin nombre) y las demás por cercanía. "Mayoreo" cambia el precio al tocarlo; "Efectivo" abre transferencia, a deber, pedido y consignación. Si sales a la mitad, el inicio ofrece seguirla. Desde una tienda conocida se propone lo que llevó la última vez. Lo que queda a deber, a consignación o es pedido necesita nombre.

### Avisos de la abuela
Está junto al nombre, en el inicio de cada quien. El número son avisos que no se han visto; al tocarla salen el resumen de la semana, los pedidos por entregar o preparar, lo atrasado por cobrar, las tiendas que tocan, los insumos en el mínimo y los sueldos. Se ven al abrir la app: no llegan como notificación al teléfono.

General es uno solo en pantalla; por dentro se sigue guardando en "Menudeo general" o "Mayoreo general" según el precio, igual que en la hoja.

## Vendedores: comisión, sueldo + comisión o precio vendedor

En Más > Equipo, al marcar "Vende", eliges cómo se le paga: **Solo comisión** o **Sueldo + comisión** (sueldo fijo por semana, aunque no venda). La comisión es un % de la **ganancia** de lo que vende (venta menos costo de producto); la general es 28%, el 40% del 70%, como en tu hoja. Cada vendedor puede tener la suya. Los cambios cuentan **a partir de la fecha** que pongas: las semanas anteriores se quedan como estaban.

**Precio vendedor.** La tercera opción es para quien compra las galletas más baratas y se queda con lo que gane al revenderlas. No cobra comisión ni sueldo y no entra a la app. Cuando se lleve galletas: Vender > Cambiar > su nombre (o "Se lleva galletas" en su ficha de Equipo). Si paga después, usa "Me lo debe"; si puede regresar lo que no venda, usa "Consignación" y luego "Liquidar". De la ganancia de esas ventas no sale comisión: cocina y negocio se la reparten en la misma proporción de siempre (con 42% y 30%, es 58% y 42%). El precio se pone en cada producto; si se deja vacío se calcula solo: mayoreo menos la comisión general de la ganancia, redondeado.

Los pagos se registran por persona (o a todos juntos) y cada quien ve en "Mi pago" lo que lleva y lo que se le debe. Si después de pagar una semana se anota, se corrige o se borra una venta de esos días, la diferencia sale en "Sueldos por pagar" como **ajuste de la semana**; lo que se pagó de más se descuenta del siguiente pago. En Cuentas, "¿Cuánto deja cada vendedor?" compara lo que vende contra lo que se le paga.

## Ruta del día

En Tiendas > Ruta salen las tiendas que toca resurtir (o también las de "pronto"), ordenadas para dar la vuelta más corta desde donde estás. "Abrir en Google Maps" arma la ruta completa con todas las paradas (de 10 en 10). En cada parada: Vender, Llegar, Avisar por WhatsApp (mensaje ya escrito con lo que llevó la vez pasada) y "Hoy no" para quitarla del día. Las tiendas a las que ya les vendiste hoy salen como visitadas. Resurtir y Ruta toman en cuenta las visitas de todo el equipo: si a una tienda la surtió otra persona, el vendedor ve la fecha y qué llevó, pero no cuánto se cobró.

## Si se interrumpe una venta

Lo que vas llenando se guarda solo en el teléfono. Si se cierra la app o tocas fuera, al volver a abrir la venta sale "Sigue donde te quedaste"; dura 24 horas o hasta que la guardes. La ubicación ya no cambia nada mientras escribes: solo propone la tienda más cercana si aún no eliges una.

## Plan de la semana (Cocina)

Estima cuántas tandas de cada receta hacer en los próximos 7 días: los pedidos por entregar, lo que suelen llevar las tiendas que tocan resurtir (promedio de sus últimas 3 compras) y el menudeo de las últimas 4 semanas. Las tiendas que llevan más del doble de su frecuencia sin comprar cuentan a medias.

## Impresora de tickets

Más > Impresora de tickets (cada teléfono guarda la suya). Tres formas:
- **Bluetooth:** Chrome en Android se conecta directo a la impresora (la primera vez la eliges de la lista). Funciona con la mayoría de impresoras térmicas Bluetooth de 58 y 80 mm (ESC/POS).
- **App RawBT:** si tu impresora no aparece en la lista (Bluetooth "clásico"), instala RawBT de Play Store, vincula ahí la impresora y la app le manda los tickets.
- **Del sistema:** la impresión normal del teléfono o la computadora.

Arriba sale el logo de La Morita en blanco y negro. El administrador puede subir otro en la misma pantalla (mejor un logo oscuro sobre fondo blanco) y queda para todo el equipo; cada teléfono puede apagarlo. En iPhone ningún navegador permite Bluetooth; ahí solo funciona "Del sistema". En cada venta, el botón Imprimir saca el ticket (sin acentos, porque casi todas las térmicas los imprimen mal).

## La abuela y sus nietos
- **¿Cómo nos fue?**: la semana pasada contada por la abuela, en pantallas tipo historia (toca a la derecha para avanzar, a la izquierda para regresar, deja el dedo para pausar). Sale sola una vez por semana al entrar; también está en Hoy o Inicio, Cuentas, Mi pago y Cocina.
- Cada quien ve lo suyo: el admin la venta, el reparto, lo más pedido y lo pendiente; el vendedor lo que vendió, su mejor tienda y lo que ganó; la cocina las tandas horneadas, los kilos que salieron, su parte y el plan de los próximos días. Al final se puede compartir por WhatsApp.
- Avisos con la abuela al guardar una venta, una horneada, un cobro o una consignación; confeti cuando alcanzas la venta de la semana pasada o es la mejor semana del año.
- Los números grandes cuentan hacia arriba. Si el teléfono tiene "reducir movimiento", no hay animaciones.
- Los personajes salen de los SVG de la carpeta personajes del proyecto (js/mascota.js).

## Compras, insumos y recetas

- **Compras** (Más > Compras): cada compra lleva renglones. Un renglón de **ingrediente** (insumo, cantidad y lo que pagaste) sube el inventario y guarda el precio por kilo; un renglón de **otro gasto** (bolsas, gas, gasolina…) solo cuenta como gasto. Puedes tomarle foto al ticket.
- **Recetas** (Más > Productos y precios): una tanda usa ciertos ingredientes y rinde ciertos gramos de galleta. Vienen en el archivo que importas, tomadas de tu hoja MATERIA PRIMA PRECIOS.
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
- Todo se cambia en Más > Ajustes y en Más > Equipo. Si cambias los porcentajes, cuentan desde la semana en curso: las anteriores se quedan como estaban.

## Mantenimiento

- **Respaldo:** Más > Ajustes > Respaldo completo, una vez al mes. El de "Ventas para Excel" abre en Sheets.
- **Cierre de año:** el año en curso y el pasado siempre se quedan abiertos, para poder entregar, cobrar y liquidar lo de diciembre. Cuando un año ya tiene más de uno de haber terminado, sale el botón en Más > Ajustes (el de 2026 aparece en enero de 2028). Sus ventas quedan en un archivo de solo lectura y la app gasta menos lecturas del plan gratis; lo que siga pendiente no se cierra.
- **Si cambias archivos:** súbele uno al número de `VERSION` en `sw.js` y en `js/version.js` (tienen que ser iguales). La app abre con la copia guardada en el teléfono, baja la nueva por detrás y avisa "Hay una versión nueva de la app". En Más, hasta abajo, dice qué versión tiene cada quien.
- **Con mala señal:** la app abre con lo guardado y sube los cambios cuando vuelve el internet. La primera vez en cada teléfono sí necesita buena señal.

## Archivos

- `index.html`, `css/app.css`: pantalla y estilos.
- `js/main.js`: arranque y aviso de versión nueva. `js/app.js`: pestañas, rutas y permisos. `js/store.js`: datos, reparto, comisiones, importar y respaldar.
- `sw.js` y `js/version.js`: copia para abrir sin señal y número de versión.
- `js/views/`: Ventas, venta y nota (`pedido.js`), Inicio (`inicio.js`), Tiendas y mapa (`clientes.js`), Cuentas y Mi pago (`panel.js`), Cocina (horneadas e insumos), Más (productos, recetas, compras, equipo, pagos, ajustes).
- `js/backend-firebase.js`: conexión con Firebase. `js/config.js`: tu configuración.
- `js/main-demo.js`, `js/datos-demo.js` y `js/backend-local.js`: solo para la vista previa, con personas, tiendas y ventas inventadas.
- `vendor/`: Firebase 13.4, Leaflet 1.9.4 (mapa con OpenStreetMap) y la letra Rubik, incluidos para no depender de otros sitios.
- `firestore.rules`: quién puede leer y escribir qué.
