# Sistema de diseño móvil de AgroTech · «Plaza de mercado»

Versión 1 · AT-07-001 (actividad 7) · 2026-12-10. Los tokens viven en `app/src/tema/tema.js` y los componentes base en
`app/src/componentes/`. Las capturas del antes y el después están en `docs/diseno/PROTOTIPOS.md`.

## 1. Sujeto, público y tarea principal
- **Sujeto:** un mercado campesino digital del Norte de Santander (Pamplona, Silos, Chitagá, Ábrego, Ocaña…). Los productores
  publican papa, cebolla, plátano, café, mora y lácteos; los consumidores compran directamente y pagan contra entrega o en
  línea con Wompi.
- **Público:**
  - productores rurales, a menudo mayores y con poca costumbre de las apps;
  - consumidores de los cascos urbanos;
  - el administrador de la asociación.
  Usan teléfonos Android de gama media, al sol, con señal débil o intermitente.
- **Tarea principal:** encontrar producto fresco cerca y comprarlo con confianza: qué es, cuánto cuesta por unidad de venta,
  quién lo vende y cómo se paga.

## 2. Concepto
La **plaza de mercado del sábado**. Allí el precio se escribe a mano en una tablilla amarilla clavada en el bulto, el
producto se ve de cerca y se le compra a una persona con nombre.

De ahí salen las tres decisiones del sistema:
1. **La tablilla de precio es el único elemento memorable.** Es una etiqueta amarilla maíz con la cifra en letra grande y
   tinta café. Aparece en la tarjeta del catálogo, en la ficha y en el total del carrito. Todo lo demás es sobrio.
2. **Tinta café, no negro.** El texto usa el café tostado de la región: alto contraste (15:1) y un tono propio, que no es el
   negro neutro de cualquier plantilla.
3. **El verde es para actuar.** El verde cafetal se reserva para las acciones principales (agregar, confirmar, pagar) y para
   «aprobado». La cabecera deja de ser una barra verde: es blanca, con el título en tinta café.

## 3. Tokens

### 3.1 Color (6 colores base y sus usos)
| Nombre | Hex | Uso |
|---|---|---|
| Tinta café | `#2E2118` | Texto principal, iconos, títulos |
| Verde cafetal | `#1E6B45` | Acción principal, enlaces, estado aprobado |
| Maíz | `#F2B705` | Tablilla de precio y marcas de pendiente (siempre con tinta café encima, nunca texto blanco) |
| Neblina | `#EEF1EC` | Superficies: buscador, bloques de datos, fondo de las fotos mientras cargan |
| Blanco cal | `#FFFFFF` | Fondo de pantallas y tarjetas |
| Achiote | `#B3261E` | Errores y rechazos |

**Derivados funcionales** (definidos en `tema.js`, todos con contraste comprobado):
- café medio `#6B5A4B` para el texto secundario;
- borde `#8A7A6A`, con 4:1 sobre blanco para los controles (WCAG 1.4.11);
- brote `#E3F1E8` como fondo de lo elegido;
- maíz claro `#FFF4CC` para «sin señal» y «pendiente»;
- azul chiva `#1F4E8C` para la información y «enviando»;
- rosa achiote `#FBE9E7` como fondo del error.

**Regla:** ningún estado se comunica solo con color. Siempre lleva icono y texto (RNF-02).

### 3.2 Tipografía
Dos familias con licencia SIL OFL 1.1 (`@expo-google-fonts`, empaquetadas en la app, nunca cargadas por red):
- **Atkinson Hyperlegible** (400 y 700) para todo el texto de interfaz. La diseñó el Braille Institute para personas con baja
  visión: distingue I/l/1 y 0/O, lo que importa en precios, cantidades y códigos para un público mayor y a pleno sol.
- **Bricolage Grotesque** (700 y 800) solo para los títulos de pantalla, la tablilla de precio y los totales. Es una
  grotesca con carácter, de trazo apretado, que recuerda a la letra pintada de los avisos de la plaza sin sacrificar la
  lectura.

Si las fuentes no se instalan (D1), el sistema cae en la fuente del sistema con los mismos pesos y la misma escala.

**Escala** (sp, se respeta el tamaño de letra del teléfono):

| Token | Tamaño / interlínea | Uso |
|---|---|---|
| `texto.pequeno` | 15 / 20 | Detalles y ayudas (mínimo legible) |
| `texto.base` | 18 / 26 | Cuerpo y controles |
| `texto.titulo` | 22 / 28 | Encabezados de sección y de pantalla |
| `texto.grande` | 28 / 34 | Nombre del producto y total |
| `texto.precio` | 34 / 38 | Tablilla de la ficha |

### 3.3 Espaciado, radios, elevación y movimiento
- **Espaciado:** retícula de 4: `xs 4 · s 8 · m 16 · l 24 · xl 32 · xxl 48`.
- **Toque:** mínimo 48 dp en todo control, cabecera incluida; 56 dp en los botones principales.
- **Radios con jerarquía:** no un único radio para todo.

  | Radio | Valor | Uso |
  |---|---|---|
  | `radio.tablilla` | 4 | Etiqueta de papel |
  | `radio.control` | 12 | Botones y campos |
  | `radio.tarjeta` | 20 | Tarjetas y bloques |
  | `radio.pastilla` | 999 | Filtros y estados |
- **Medidas fijas** (`medida`): foto de fila 112, miniatura 72, campo de cantidad 88, círculo de estado vacío 72, foto de
  ficha hasta 360, avatar 48 y botón de compra de al menos 200; `anchoEstrecho` 360 (ancho útil por debajo del cual la
  pantalla se reorganiza) y `columnaTexto` 160 (ancho mínimo de una columna de texto junto a un icono). **Iconos**
  (`tamanoIcono`): 14, 16, 22, 26 y 44. **Grosores de borde** (`grosor`): `fino` 1 (divisores y tarjetas), `control` 2
  (botones, campos, opciones) y `franja` 6 (franja lateral de los avisos). Ninguna pantalla usa números sueltos para estas
  medidas ni para los bordes.
- **Elevación:** los bordes separan, no las sombras. Hay un solo nivel de sombra (`elevacion.barra`), para las barras fijas
  inferiores que flotan sobre la lista.
- **Movimiento:** al tocar, el control se reduce al 97 % y se oscurece (respuesta a la acción). No hay animaciones de entrada
  ni efectos decorativos. Con «reducir movimiento» activo, la reducción de escala se desactiva.

## 4. Maquetación
Alineación a la izquierda en toda la app; los números de dinero se alinean a la derecha en los totales.

```
Catálogo                        Ficha                            Carrito / pago
┌──────────────────────────┐    ┌──────────────────────────┐     ┌──────────────────────────┐
│ Catálogo         ● En lí │    │ ←  Producto      ● En lí │     │ ←  Mi carrito    ● En lí │
│ [🔍 Buscar papa, café…  ]│    │ [        foto         ]  │     │ Rosa P. · Silos  (bloque)│
│ (Silos▾)(Categoría▾)(…)  │    │ ▌$ 85.000 ▐ por bulto    │     │  foto  Papa  [−][1][+]    │
│ 9 productos              │    │ Papa pastusa             │     │            Subtotal  85k │
│ ┌─────────┐ ┌─────────┐  │    │ Tubérculos               │     │ ▌Total $ 85.000▐         │
│ │  foto   │ │  foto   │  │    │ ┌ Disponible  20 bultos ┐│     │ Entrega: punto, franja   │
│ │▌$85.000▐│ │▌$38.000▐│  │    │ │ Municipio   Silos     ││     │ Pago: (•) contra entrega │
│ │Papa past│ │Cebolla  │  │    │ └───────────────────────┘│     │       ( ) en línea Wompi │
│ │20 bultos│ │30 arrob.│  │    │ (RP) Rosa P. ✓ verificada│     │ 🔒 nota de Wompi          │
│ └─────────┘ └─────────┘  │    │ ─────────────────────────│     │ [   Confirmar pedido   ] │
│ [🛒][📋][💬][👤] barra   │    │ [−][1][+] [Agregar ▶]    │     └──────────────────────────┘
└──────────────────────────┘    └──────────────────────────┘
```

**Pago:** una tarjeta de estado con icono, título, importe en tablilla y explicación.
- **Pendiente** («Falta pagar este pedido»), en maíz. Las acciones «Pagar con Wompi» y «Verificar pago» van dentro de la misma tarjeta.
- **Rechazado** («El pago no pasó»), en achiote, con «Intentar de nuevo» y «Cambiar a contra entrega».
- **Aprobado** («Pago en línea aprobado»), en verde brote con borde cafetal. Solo aparece cuando el servidor devuelve
  `estadoPago = APROBADO`, tras la confirmación firmada de Wompi.

Debajo van el chat, la cancelación y, después, el seguimiento del pedido.

**Letra grande (hasta el 200 %).** Ningún texto lleva límite de líneas ni desactiva el escalado. Cuando el ancho útil
(`ancho / escala de letra`) baja de `medida.anchoEstrecho`, el hook `useEstrecho` reorganiza la pantalla:
- el catálogo pasa a una columna;
- la barra inferior se reparte en dos filas;
- el indicador de conexión deja solo el punto, aunque conserva su etiqueta accesible;
- la línea de tiempo del pedido se apila en vertical;
- la tablilla grande usa el tamaño normal.

Las filas de cantidad, de datos y de totales bajan a la línea siguiente en lugar de salirse. El título de la cabecera es
propio (`TituloEncabezado`): se parte en varias líneas y nunca queda cortado. La E2E `Diseño: texto al 200 %` lo comprueba
y exige 0 recortes.

**Patrones añadidos en AT-08-001 (las 41 pantallas):**
- **Tarjeta que se parte.** Fila con un elemento fijo (avatar, icono, foto) y una columna de texto. La fila lleva
  `flexWrap: 'wrap'` y el texto `flexGrow: 1, flexShrink: 1, flexBasis: medida.columnaTexto, minWidth: 0`. Con letra
  normal van lado a lado; al 200 % el texto pasa debajo, con todo el ancho. Se usa en Usuarios, la ficha del usuario,
  Reportes, Revisar reporte y la bienvenida.
- **Nada más ancho que su contenedor.** `maxWidth: '100%'` en las pastillas de `Opciones`, en `EtiquetaEstado` y en
  `BotonGrande`, con el texto `flexShrink: 1`: con letra grande el rótulo pasa a dos líneas dentro del control.
- **`partible`** (`tema/pantalla.js`): en la web permite partir cadenas sin espacios, como los correos, en vez de que se
  salgan. Solo se usa en datos de contacto.
- **Con poco ancho (`useEstrecho`):** la tarjeta de «Mis productos» se apila, con la foto a todo el ancho, y el título de la
  cabecera baja al tamaño de cuerpo, sin dejar de escalar, para que no parta palabras («producto/s»).
- **Gráficos tocables:** si una marca del gráfico mide menos de 48 dp (las barras de 30 días de «Mis ventas»), no es un botón
  suelto. Todo el gráfico es una zona táctil y dos flechas de 48 dp recorren los valores, con una lectura anunciada al lector
  de pantalla (`accessibilityLiveRegion`).

La E2E `roles.spec.js` recorre las 41 pantallas de los tres roles a 412 px y con el texto al 200 %, y exige 0 problemas de
accesibilidad (nombre y 48 dp) y 0 desbordes.

## 5. Principios
1. **El precio se lee primero y sin dudas:** la cifra, la unidad de venta («por bulto») y el total, siempre juntos.
2. **Una persona vende:** el nombre del productor, su municipio y su verificación acompañan al producto.
3. **Confianza en el pago:** la app nunca muestra «aprobado» por su cuenta. El estado viene del servidor y se explica en
   palabras sencillas.
4. **Funciona sin señal:** los avisos de conexión usan el maíz claro con icono y no bloquean lo que se puede hacer.
5. **Grande, contrastado y tocable:** 18 sp de base, 48 dp de toque y contraste AA en todo par de texto y fondo.
6. **Iconos vectoriales en lugar de emojis:** un solo juego (Material Design Icons de Pictogrammers, vía
   `@react-native-vector-icons/material-design-icons`; licencias en `LICENCIAS.md`) que se ve igual en todos los teléfonos.
   Los emojis cambian de aspecto según el fabricante y faltan en algunos Android de gama baja. `Icono.js` expone 34 nombres
   semánticos (`carrito`, `seguro`, `reportar`…), así que las pantallas no dependen del nombre del glifo. La fuente de iconos
   pesa 1,3 MB porque incluye todos los glifos; un subconjunto queda como mejora posible.

## 6. Revisión del plan frente a los rasgos genéricos (Frontend Design)
| Rasgo genérico | Primer borrador | Decisión final y motivo |
|---|---|---|
| Fondo crema con serif y acento terracota | Fondo «fique» `#F3EEE4` para evocar el costal | **Cambiado:** fondo blanco cal y superficies neblina frías. El crema con terracota es la marca de lo generado; aquí no aporta legibilidad al sol |
| Verde de material por defecto (`#2E7D32`) en una barra de cabecera | Se mantenía la barra verde | **Cambiado:** el verde cafetal queda solo para las acciones y la cabecera pasa a blanco con tinta café. Una barra verde plana es la plantilla de cualquier app agrícola |
| Dos apuestas visuales a la vez | Franja multicolor de chiva bajo la cabecera, además de la tablilla | **Quitada la franja:** una sola apuesta (la tablilla de precio) se recuerda mejor; la franja competía con las fotos del producto |
| Tarjetas idénticas con el mismo radio y la misma sombra gris | Tarjetas con sombra | **Cambiado:** radios con jerarquía (4/12/20), bordes en lugar de sombras y sin degradados |
| Metadatos unidos con puntos medios («A · B · C») | Se heredaban del diseño anterior | **Cambiado** en las pantallas rediseñadas: cada dato va en su línea o con su icono |
| Etiquetas en mayúsculas sostenidas sobre cada título y flechas «→» en los botones | No previstas | Se mantienen fuera: los títulos de sección son frases normales |
| Tipografía por defecto (Inter, Roboto, Poppins) | Poppins | **Cambiado** a Atkinson Hyperlegible, por una razón del público (baja visión, sol), más Bricolage solo para las cifras |
| Emojis como iconos | Heredados | **Cambiado** a un juego vectorial único |

**Modo oscuro:** no se incluye en esta versión. La app se usa sobre todo de día y al aire libre, donde el claro se lee mejor.
El sistema separa los tokens por función, así que añadir un tema oscuro después solo exige otra tabla de colores.

## 7. Contraste comprobado (WCAG 2.2, AA)
La prueba `app/__tests__/tema.test.js` calcula la relación de contraste de cada par de texto y fondo del sistema y exige
4,5:1 para el texto (3:1 para los bordes de los controles y los elementos gráficos). Son 33 pares: los 22 de
AT-07-001 y 11 de AT-08-001, que cubren los mosaicos de inicio, las estrellas, el chat, los contadores y el aviso flotante.
La tabla completa con las cifras está en `.orchestration/tasks/AT-08-001/attempt-1/evidence/contraste.md`, generada a
partir de esa prueba.

Cada componente base tiene su propia prueba en `app/__tests__/componentes.test.js`:
- rol y nombre accesible;
- estados;
- área táctil de 48 dp;
- texto sin `allowFontScaling={false}` ni `maxFontSizeMultiplier` por debajo de 2;
- sin `numberOfLines`.

## 8. Componentes base
| Componente | Archivo | Notas de accesibilidad |
|---|---|---|
| Botón | `BotonGrande.js` | `button`, estado `disabled`, 56 dp, variantes primario, secundario y peligro, icono opcional |
| Campo | `CampoTexto.js` | Etiqueta visible y accesible, error asociado, 52 dp |
| Tarjeta de producto | `TarjetaProducto.js` | Una sola etiqueta accesible con nombre, precio, cantidad y municipio |
| Precio | `Precio.js` | Tablilla con la unidad de venta en la etiqueta accesible |
| Etiqueta de estado | `EtiquetaEstado.js` | Icono, texto y color; nunca solo color |
| Cabecera | `encabezado.js` | Título propio (`header`, sin límite de líneas), botón «Atrás» de 48 dp entero dentro de la pantalla (nombre distinto de los botones «Volver» de las pantallas) e indicador de conexión |
| Estado vacío, error y sin conexión | `EstadoVacio.js`, `Aviso.js`, `AvisoSinSenal.js` | `alert` en los errores; mensaje y acción para salir del estado. `Aviso` tiene los tipos error, info, éxito y sin señal, cada uno con icono y franja lateral |
| Icono | `Icono.js` | Decorativo por defecto (oculto a los lectores); con `etiqueta` pasa a ser una imagen con nombre |
| Cantidad | `Cantidad.js` | Botones − y + de 48 dp con nombre, campo numérico centrado; variante compacta para la barra de compra |
| Opciones | `Opciones.js` | `radio` con estado `checked`; la elegida lleva marca de verificación además del color; variante apilada con detalle |
| Pedido | `EstadoPedido.js`, `TarjetaPedido.js`, `DetallePedido.js` | Línea de tiempo con etiqueta «Estado: X, paso n de 4»; historial con «Estado, fecha» por fila |
| Chat y reporte | `BotonChat.js`, `BotonReportar.js` | Icono vectorial; contador de mensajes en tablilla maíz; «Cancelar pedido» usa la variante de peligro |

## 9. Alcance de esta versión
- **AT-07-001:** catálogo, ficha, carrito, confirmación, detalle del pedido y pago con Wompi del consumidor, más los
  componentes compartidos.
- **AT-08-001:** el sistema se extiende a las 41 pantallas de los tres roles (acceso, consumidor, productor y panel del
  administrador). Sin emojis en ninguna pantalla (lo exige `estilo.test.js`), con iconos vectoriales, tokens del tema en
  lugar de valores sueltos y los patrones de la sección 4. El catálogo de pantallas, con sus capturas a 412 px y al 200 %,
  está en `PROTOTIPOS.md`.
- **Pendiente:** la aprobación definitiva del diseño por el director, tras revisarlo en el entorno local
  (`REVISION_LOCAL.md`).
