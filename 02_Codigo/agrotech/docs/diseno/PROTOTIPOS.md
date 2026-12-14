# Prototipos del rediseño «Plaza de mercado»: antes y después

AT-07-001 · 2026-12-10. Las capturas son de la compilación web local de la app (Expo, 390 × 844, escala 2,8), tomadas por la
prueba `e2e/ui/diseno.spec.js` con datos de prueba y el simulador de Wompi del entorno E2E (sin dinero real ni claves de
producción). La misma prueba revisa en cada pantalla que todo control tenga nombre accesible y un área táctil de al menos
48 × 48.

Recorrido: catálogo → ficha → agregar → carrito → confirmar → pago pendiente → verificar → rechazado → aprobado.

| # | Pantalla | Antes | Después |
|---|---|---|---|
| 1 | Catálogo | ![](capturas/antes/01_catalogo.png) | ![](capturas/despues/01_catalogo.png) |
| 2 | Ficha del producto | ![](capturas/antes/02_ficha.png) | ![](capturas/despues/02_ficha.png) |
| 3 | Ficha tras agregar | ![](capturas/antes/03_ficha_agregado.png) | ![](capturas/despues/03_ficha_agregado.png) |
| 4 | Carrito | ![](capturas/antes/04_carrito.png) | ![](capturas/despues/04_carrito.png) |
| 5 | Confirmar compra (entrega y pago) | ![](capturas/antes/05_confirmar_compra.png) | ![](capturas/despues/05_confirmar_compra.png) |
| 6 | Pago pendiente | ![](capturas/antes/06_pago_pendiente.png) | ![](capturas/despues/06_pago_pendiente.png) |
| 7 | Verificar el pago | ![](capturas/antes/07_pago_verificar.png) | ![](capturas/despues/07_pago_verificar.png) |
| 8 | Pago rechazado | ![](capturas/antes/08_pago_rechazado.png) | ![](capturas/despues/08_pago_rechazado.png) |
| 9 | Pago aprobado | ![](capturas/antes/09_pago_aprobado.png) | ![](capturas/despues/09_pago_aprobado.png) |

## Qué cambió y por qué

### Catálogo
- La barra verde de cabecera pasa a ser blanca con el título en Bricolage. El verde queda para las acciones.
- El buscador es una pastilla neblina con el icono a la izquierda y un botón «Buscar» con nombre.
- Los filtros llevan icono; el elegido se marca con verde, fondo brote y una marca de verificación (no solo color).
- El resumen dice dónde se busca: «15 productos en Silos».
- El precio va en la **tablilla maíz**, con la unidad debajo («por bulto»). Existencias y municipio llevan icono vectorial.
- La barra inferior usa iconos vectoriales con palabras cortas (Carrito, Pedidos, Mensajes, Cuenta). El nombre accesible
  conserva el texto completo («Mi carrito (n)», «Mis pedidos»…) y el contador del carrito es una tablilla maíz.

### Ficha
- Foto a todo el ancho, categoría, nombre en grande y tablilla de precio con la unidad al lado.
- Datos «Disponible» y «Municipio» en filas con icono.
- Tarjeta del productor: «Lo cultiva», nombre, «Productor verificado», calificación («4,5 de 5 (2)») y «Ver opiniones».
- Barra fija de compra: cantidad compacta y «Agregar al carrito» siempre a la vista. Al agregar aparece un aviso de éxito
  con «Ver carrito».

### Carrito y confirmación
- Un bloque por productor («Pedido 1 de Rosa P.») con total por línea y subtotal.
- Entrega y Pago en tarjetas separadas. Los métodos de pago son opciones apiladas con icono y explicación; el elegido lleva
  marca de verificación.
- La explicación del pago en línea dice qué pasa después: la página segura de Wompi y que el productor acepta cuando el pago
  esté aprobado. Debajo, una nota fija: AgroTech no ve ni guarda los datos de la tarjeta.
- Barra fija con «Total», la tablilla grande y «Confirmar pedido».

### Pago (pendiente, verificar, rechazado y aprobado)
- Una tarjeta de estado arriba con icono, título en palabras («Falta pagar este pedido», «El pago no pasó»), el importe en
  tablilla y la nota de seguridad de Wompi.
- Acciones con icono: pagar (candado), intentar de nuevo, cambiar a contra entrega.
- El chat con el productor es una tarjeta sobria con icono vectorial; el contador de mensajes es una tablilla maíz.
- «Cancelar pedido» usa la variante de peligro (achiote), para no confundirse con las acciones de pago.
- La línea de tiempo del pedido usa puntos con iconos y tramos; el tramo recorrido se pinta en verde.
- **Pago aprobado (intento 2):** tarjeta verde brote «Pago en línea aprobado», con el importe en tablilla y la frase
  «Wompi confirmó el pago en línea de este pedido». Sustituye a la etiqueta suelta del intento 1, para que los cuatro
  estados tengan la misma forma: pendiente en maíz, verificar en azul, rechazado en achiote y aprobado en verde.
- **La decisión del estado del pago no cambió:** la app solo muestra «aprobado» cuando el servidor lo confirma.
  - La tarjeta solo aparece con `metodoPago = EN_LINEA` y `estadoPago = APROBADO`, que el servidor fija tras la confirmación firmada de Wompi.
  - `app/src/pagos/resultadoPago.js` solo cambió el tipo visual del aviso a «éxito» y quitó el «✓» del texto.
  - Lo comprueban CP-18 en `app/__tests__/pedidos.test.js` (la tarjeta aparece si el pago está aprobado y no aparece si está rechazado) y la captura `09_pago_aprobado.png`.

## Texto al 200 % (capturas en `capturas/escalado/`)
La E2E `Diseño: texto al 200 %` hace el recorrido de compra en un viewport de 206 × 458 CSS a escala 2. En la pantalla del
Pixel 7, eso equivale a duplicar el tamaño de toda la letra.

**Qué recorre.** Una productora de Chinácota publica «Cebolla junca recién cortada de la vereda» (el nombre es largo a
propósito) y una consumidora la compra con pago en línea.

**Qué se considera un problema.** En cada pantalla, la prueba busca:
- textos cortados con elipsis o con desbordamiento oculto;
- elementos que se salen por los lados (salvo las franjas de filtros, que se desplazan a lo ancho);
- una página que se desplaza a lo ancho.

| Captura | Primer intento (antes de corregir) | Final |
|---|---|---|
| `10_catalogo_200` | Nombres cortados en la rejilla de 2 columnas; «Pedidos» y «Mensajes» cortados en la barra inferior; el título tapado por el indicador | 0 problemas: una columna, barra en dos filas, el indicador solo con el punto |
| `11_ficha_200` | La fila de cantidad y el botón se salían por la derecha; «Disponible», «Municipio» y el precio también | 0: el «+» y el botón bajan de línea, y el valor de cada dato pasa debajo de su etiqueta |
| `12_carrito_200` | La barra del total y la tablilla grande ensanchaban la página, que se desplazaba a lo ancho, y la flecha «Atrás» se salía 4 px por la izquierda (en todas las pantallas) | 0: la tablilla usa el tamaño normal, la barra del total se reparte en varias filas y la flecha ya no tiene margen negativo |
| `13_pago_pendiente_200` | La tablilla del total del pedido se salía por la derecha (de 117 a 216 px en un ancho de 206) | 0: la fila del total baja de línea; además, la línea de tiempo se apila en vertical, para que sus cuatro rótulos no queden apretados |

El recorrido funcional (agregar, confirmar, ver el pago pendiente) se completó con la letra al 200 % en todas las
ejecuciones de este intento. Las fallidas lo fueron solo por la lista de recortes.

## Accesibilidad comprobada
| Revisión | Antes | Después |
|---|---|---|
| Controles sin nombre o con área táctil menor de 48 × 48 (9 pantallas) | 8 (el botón atrás de la librería, 30 × 30) | 0 |
| Pares de color con contraste AA (prueba `tema.test.js`) | sin prueba | 22/22 |
| Recortes o desbordes con el texto al 200 % (4 pantallas) | sin prueba | 0 |
| Estados comunicados solo con color | chips de color con emoji | icono + texto + color en todos |

El botón atrás propio mide 48 × 48 y se llama «Atrás», distinto de los botones «Volver» de algunas pantallas, para que el
lector de pantalla no anuncie dos controles con el mismo nombre.

## Las 41 pantallas de los tres roles (AT-08-001)

Capturas de la E2E `e2e/ui/roles.spec.js` con datos de prueba ficticios (Rosa, productora de Cácota; Andrés, consumidor):
- `capturas/pantallas/normal/`: 412 × 915 CSS (Pixel 7);
- `capturas/pantallas/200/`: 206 × 458 a escala 2, que equivale a la letra al 200 %.

En cada pantalla la prueba exige:
- 0 controles sin nombre accesible o con un área táctil menor de 48 × 48;
- 0 textos cortados o fuera de la pantalla.

Los resultados por pantalla están en `<rol>_revision.json`, en la misma carpeta.

| Rol | # | Pantalla | Qué resuelve | 412 px | 200 % |
|---|---|---|---|---|---|
| Acceso | 1 | Bienvenida | Marca, lema en tablilla y tres razones con icono; entrar o crear cuenta | [ver](capturas/pantallas/normal/consumidor_01_bienvenida.png) | [ver](capturas/pantallas/200/consumidor_01_bienvenida.png) |
| Acceso | 2 | Registro: tipo de cuenta | Productor o consumidor, con icono y explicación | [ver](capturas/pantallas/normal/consumidor_02_registro_tipo.png) | [ver](capturas/pantallas/200/consumidor_02_registro_tipo.png) |
| Acceso | 3 | Registro: datos | Campos con etiqueta visible y autorización de datos | [ver](capturas/pantallas/normal/consumidor_03_registro_datos.png) | [ver](capturas/pantallas/200/consumidor_03_registro_datos.png) |
| Acceso | 4 | Iniciar sesión | Correo o celular y contraseña; error genérico | [ver](capturas/pantallas/normal/consumidor_04_iniciar_sesion.png) | [ver](capturas/pantallas/200/consumidor_04_iniciar_sesion.png) |
| Acceso | 5 | Recuperar contraseña | Barra de progreso «Paso 1 de 2» (es una secuencia real): correo y luego código | [ver](capturas/pantallas/normal/consumidor_05_recuperar.png) | [ver](capturas/pantallas/200/consumidor_05_recuperar.png) |
| Consumidor | 6 | Catálogo | Buscador, filtros con marca, tablilla de precio | [ver](capturas/pantallas/normal/consumidor_06_catalogo.png) | [ver](capturas/pantallas/200/consumidor_06_catalogo.png) |
| Consumidor | 7 | Ficha del producto | Foto, precio, productor y barra fija de compra | [ver](capturas/pantallas/normal/consumidor_07_producto.png) | [ver](capturas/pantallas/200/consumidor_07_producto.png) |
| Consumidor | 8 | Opiniones del productor | Promedio con estrellas y número de opiniones; comentarios literales con su autor y «Reportar comentario» | [ver](capturas/pantallas/normal/consumidor_08_opiniones_productor.png) | [ver](capturas/pantallas/200/consumidor_08_opiniones_productor.png) |
| Consumidor | 9 | Reportar | Motivos como opciones con detalle; «Otro» exige descripción | [ver](capturas/pantallas/normal/consumidor_09_reportar.png) | [ver](capturas/pantallas/200/consumidor_09_reportar.png) |
| Consumidor | 10 | Carrito | Un bloque por productor, entrega, pago y total fijo | [ver](capturas/pantallas/normal/consumidor_10_carrito.png) | [ver](capturas/pantallas/200/consumidor_10_carrito.png) |
| Consumidor | 11 | Mis pedidos | Activos y finalizados, filtro por periodo | [ver](capturas/pantallas/normal/consumidor_11_pedidos.png) | [ver](capturas/pantallas/200/consumidor_11_pedidos.png) |
| Consumidor | 12 | Pedido | Estado del pago, línea de tiempo, chat y cancelación | [ver](capturas/pantallas/normal/consumidor_12_pedido.png) | [ver](capturas/pantallas/200/consumidor_12_pedido.png) |
| Consumidor | 13 | Chat | Burbujas con hora y estado de solo lectura al entregar | [ver](capturas/pantallas/normal/consumidor_13_chat.png) | [ver](capturas/pantallas/200/consumidor_13_chat.png) |
| Consumidor | 14 | Mensajes | Conversaciones con contador en tablilla | [ver](capturas/pantallas/normal/consumidor_14_mensajes.png) | [ver](capturas/pantallas/200/consumidor_14_mensajes.png) |
| Consumidor | 15 | Cuenta | Accesos a perfil, avisos, privacidad y reportes | [ver](capturas/pantallas/normal/consumidor_15_cuenta.png) | [ver](capturas/pantallas/200/consumidor_15_cuenta.png) |
| Consumidor | 16 | Mi perfil | Contacto y municipio, con errores en el campo | [ver](capturas/pantallas/normal/consumidor_16_perfil.png) | [ver](capturas/pantallas/200/consumidor_16_perfil.png) |
| Consumidor | 17 | Avisos | Bandeja con no leídos marcados por icono y texto | [ver](capturas/pantallas/normal/consumidor_17_avisos.png) | [ver](capturas/pantallas/200/consumidor_17_avisos.png) |
| Consumidor | 18 | Privacidad | Mis datos, finalidades y supresión con consecuencias | [ver](capturas/pantallas/normal/consumidor_18_privacidad.png) | [ver](capturas/pantallas/200/consumidor_18_privacidad.png) |
| Consumidor | 19 | Mis reportes | Estado de cada reporte con etiqueta | [ver](capturas/pantallas/normal/consumidor_19_mis_reportes.png) | [ver](capturas/pantallas/200/consumidor_19_mis_reportes.png) |
| Productor | 20 | Inicio | Aviso «Un pedido espera su respuesta» con «Atender pedidos»; mosaicos con icono y contadores en texto («1 por atender») | [ver](capturas/pantallas/normal/productor_01_inicio.png) | [ver](capturas/pantallas/200/productor_01_inicio.png) |
| Productor | 21 | Mis productos | Resumen de activas, publicar y tarjetas con estado | [ver](capturas/pantallas/normal/productor_02_productos.png) | [ver](capturas/pantallas/200/productor_02_productos.png) |
| Productor | 22 | Editar producto | Precio en tablilla, cantidad, pausar y retirar | [ver](capturas/pantallas/normal/productor_03_editar_producto.png) | [ver](capturas/pantallas/200/productor_03_editar_producto.png) |
| Productor | 23 | Publicar | Foto, categoría con icono, unidad, precio y vista previa | [ver](capturas/pantallas/normal/productor_04_publicar.png) | [ver](capturas/pantallas/200/productor_04_publicar.png) |
| Productor | 24 | Pedidos | Tarjetas con comprador corto, estado y valor | [ver](capturas/pantallas/normal/productor_05_pedidos.png) | [ver](capturas/pantallas/200/productor_05_pedidos.png) |
| Productor | 25 | Pedido | Aceptar, rechazar con motivo y avanzar el estado | [ver](capturas/pantallas/normal/productor_06_pedido.png) | [ver](capturas/pantallas/200/productor_06_pedido.png) |
| Productor | 26 | Chat | Igual que el del consumidor | [ver](capturas/pantallas/normal/productor_07_chat.png) | [ver](capturas/pantallas/200/productor_07_chat.png) |
| Productor | 27 | Reportar | Igual que el del consumidor | [ver](capturas/pantallas/normal/productor_08_reportar.png) | [ver](capturas/pantallas/200/productor_08_reportar.png) |
| Productor | 28 | Mis ventas | Periodo, ingresos destacados, gráfico recorrible con flechas, lo que más vende | [ver](capturas/pantallas/normal/productor_09_ventas.png) | [ver](capturas/pantallas/200/productor_09_ventas.png) |
| Productor | 29 | Mensajes | Conversaciones por pedido | [ver](capturas/pantallas/normal/productor_10_mensajes.png) | [ver](capturas/pantallas/200/productor_10_mensajes.png) |
| Productor | 30 | Avisos | Bandeja | [ver](capturas/pantallas/normal/productor_11_avisos.png) | [ver](capturas/pantallas/200/productor_11_avisos.png) |
| Productor | 31 | Cuenta | Accesos y verificación del productor | [ver](capturas/pantallas/normal/productor_12_cuenta.png) | [ver](capturas/pantallas/200/productor_12_cuenta.png) |
| Productor | 32 | Mi perfil | Contacto y municipio | [ver](capturas/pantallas/normal/productor_13_perfil.png) | [ver](capturas/pantallas/200/productor_13_perfil.png) |
| Productor | 33 | Privacidad | Igual que la del consumidor | [ver](capturas/pantallas/normal/productor_14_privacidad.png) | [ver](capturas/pantallas/200/productor_14_privacidad.png) |
| Productor | 34 | Mis reportes | Estado de cada reporte | [ver](capturas/pantallas/normal/productor_15_mis_reportes.png) | [ver](capturas/pantallas/200/productor_15_mis_reportes.png) |
| Administrador | 35 | Panel | Cifras de la plataforma, aviso con los asuntos pendientes y mosaicos con lo que pide acción («125 por revisar») | [ver](capturas/pantallas/normal/administrador_01_panel.png) | [ver](capturas/pantallas/200/administrador_01_panel.png) |
| Administrador | 36 | Reportes | Cola con motivo, estado y fecha | [ver](capturas/pantallas/normal/administrador_02_reportes.png) | [ver](capturas/pantallas/200/administrador_02_reportes.png) |
| Administrador | 37 | Revisar reporte | Palabras del reportante, contenido y decisiones con confirmación | [ver](capturas/pantallas/normal/administrador_03_revisar_reporte.png) | [ver](capturas/pantallas/200/administrador_03_revisar_reporte.png) |
| Administrador | 38 | Usuarios | Buscador y filtros: todos, por verificar, suspendidos | [ver](capturas/pantallas/normal/administrador_04_usuarios.png) | [ver](capturas/pantallas/200/administrador_04_usuarios.png) |
| Administrador | 39 | Usuario | Ficha, estado de la cuenta, contacto, verificar o suspender | [ver](capturas/pantallas/normal/administrador_05_usuario.png) | [ver](capturas/pantallas/200/administrador_05_usuario.png) |
| Administrador | 40 | Supresiones | Solicitudes de borrado de datos y su estado | [ver](capturas/pantallas/normal/administrador_06_supresiones.png) | [ver](capturas/pantallas/200/administrador_06_supresiones.png) |
| Administrador | 41 | Bitácora | Acciones de moderación con autor y fecha | [ver](capturas/pantallas/normal/administrador_07_bitacora.png) | [ver](capturas/pantallas/200/administrador_07_bitacora.png) |

Resultado de la ejecución final: 0 problemas en las 41 pantallas, en las dos vistas (6 combinaciones de rol y vista). Las
correcciones que llevaron hasta ahí están en `docs/pruebas/REGISTRO_DE_ERRORES.md` (ERR-36 a ERR-38).

## Mejoras por pantalla: distribución, jerarquía, navegación y experiencia

**Fuente:** el código de cada pantalla en la base del paquete (`7d5e5ec`) comparado con el actual (`git diff` y `git show`).
«Sin cambio» quiere decir que el código no cambió en esa dimensión.

**Cambios comunes a todas las pantallas:**
- **Sistema de diseño (`tema`):**
  - paleta de tinta café, verde cafetal y maíz;
  - letras Atkinson Hyperlegible y Bricolage Grotesque;
  - iconos vectoriales en lugar de emojis;
  - estados con icono y texto, nunca solo con color.
- **Cabecera:**
  - blanca, con el título en Bricolage, que puede ocupar dos líneas;
  - botón «Atrás» propio de 48 × 48 (el de la librería medía 30 × 30 en la web);
  - indicador de conexión reducido a un punto cuando falta ancho.
- **Componentes base:**
  - `Aviso` admite el tipo `exito`;
  - `BotonGrande` admite icono, la variante `peligro` y el modo compacto;
  - `CampoTexto` marca el foco con un borde verde;
  - las `Opciones` se apilan y explican cada opción al lector de pantalla.
- **Marco de pantalla:** contenido centrado con un ancho máximo de 960 (576 en los formularios). Con poco ancho o con la letra
  grande, las filas bajan de línea y `useEstrecho` reorganiza la pantalla.

| # | Pantalla | Distribución | Jerarquía | Navegación | Experiencia |
|---|---|---|---|---|---|
| 1 | Bienvenida | Contenido centrado; bloque de marca, tarjeta «cómo funciona» con 3 puntos y acciones agrupadas | Sello verde con brote, marca más grande y lema en tablilla maíz (antes, emoji y texto plano) | Sin cambio | Tres pasos claros: publicar, elegir y chatear, y pagar contra entrega o en línea |
| 2 | Registro: tipo de cuenta | Marco de formulario con barra de avance de 2 pasos | Título grande; mosaicos con iconos vectoriales (antes, «Paso 1 de 2» suelto) | Sin cambio | Subtítulo «Puede tener una cuenta de cada tipo con correos distintos»; la barra se lee «Paso 1 de 2» |
| 3 | Registro: datos | Rol elegido en una pastilla con «Cambiar»; barra de 2 pasos | Rol con icono sobre fondo brote (antes, línea con emoji) | «Cambiar» vuelve al paso 1 | El subtítulo explica para qué se usan los datos |
| 4 | Iniciar sesión | «Crear cuenta» en un bloque aparte, separado por una línea | Título con candado y subtítulo | Sin cambio | «Con el correo o el celular con que se registró»; se conserva el aviso sin señal |
| 5 | Recuperar contraseña | Marco de formulario con barra de 2 pasos | Icono según el paso (correo o candado) | Sin cambio | «Revise su correo. El código vence en 15 minutos.» |
| 6 | Catálogo | Buscador en pastilla y filtros con icono; con poco ancho, una columna (antes siempre dos) y barra inferior en dos filas | «N productos en {municipio}»; filtro activo con marca y borde verde; contador del carrito en tablilla | Mismos destinos, con rótulos cortos («Carrito», «Pedidos») y nombre accesible completo | Error de búsqueda anunciado; estado vacío con icono y sugerencias de categoría |
| 7 | Ficha del producto | Bloques: foto, datos, tarjeta del productor y descripción; la compra pasa a una barra fija (antes, al final del desplazamiento) | Precio en tablilla grande; tarjeta «Lo cultiva» con verificado y calificación | Sin cambio | Cantidad y «Agregar» siempre visibles; foto de respaldo por categoría; calificación leída en palabras |
| 8 | Opiniones del productor | Cabecera con iniciales; reputación en tarjeta; opiniones en tarjetas | Promedio grande junto a las estrellas; comentario como cita con franja maíz | Sin cambio | Estado vacío con explicación; estrellas vectoriales con media estrella |
| 9 | Reportar | Motivos apilados en columna | Título con bandera y el contenido reportado como subtítulo | Sin cambio | Confidencialidad con candado; se conserva el envío sin señal |
| 10 | Carrito | Tarjetas por productor, entrega y pago; total y «Confirmar pedido» en una barra fija (antes, arriba y al final) | Total en tablilla; cabecera «Pedido N de …» | Sin cambio | Métodos de pago explicados; nota «AgroTech no ve ni guarda los datos de su tarjeta»; vacío con icono |
| 11 | Mis pedidos | Filtros rotulados «Mostrar» y «Fecha»; resumen de productos sin cortar | Contraparte como título; estados como etiquetas con icono | Sin cambio | «Cargar más» (30 por página); vacío con «Ir al catálogo» |
| 12 | Pedido y pago | Tarjeta de pago con icono, título, importe y nota de seguridad; tarjeta «Pago en línea aprobado» | Línea de tiempo con tramos e iconos (antes, puntos numerados), vertical si falta ancho | Sin cambio | «El pago no pasó» en el rechazo; «Cancelar pedido» en variante de peligro; aprobado solo si lo confirma el servidor |
| 13 | Chat | Lista centrada; aviso de privacidad en pastilla; barra de escritura fija | Burbuja propia en verde claro y ajena en blanco | Sin cambio | Estados «Pendiente», «Enviado», «Leído» y «No se envió» con icono y palabra (antes, símbolos); chat cerrado con candado |
| 14 | Mensajes | Filas con avatar de iniciales; nombre y último mensaje sin cortar | No leídos en negrita con contador rojo | Sin cambio | Estado del pedido con icono; vacío con mensaje de apoyo |
| 15 | Mi cuenta | Tarjeta de identidad arriba, rejilla de 4 mosaicos y «Cerrar sesión» al final | Nombre grande y rol en verde con sello de verificado | Sin cambio | El icono de Avisos cambia si hay no leídos |
| 16 | Mi perfil | Tarjetas de identidad, contacto y ubicación | Nombre como título (antes, caja de rol y campos sueltos) | Sin cambio | Iniciales en lugar del emoji de persona; avisos de éxito |
| 17 | Avisos | Tarjetas con icono circular y flecha de destino | No leído: fondo brote, borde verde y título en negrita | Solo abre el pedido o el chat si el identificador es válido | «Cargar más»; textos de la API en palabras (`textoDeAviso`); icono según el tipo |
| 18 | Privacidad y datos | Secciones en tarjetas separadas (antes, bloques sueltos) | Título con icono y la referencia a la Ley 1581 de 2012 | «Corregir mis datos» abre el perfil | Confirmación del borrado en un panel de alerta; «Sí, borrar mis datos» en variante de peligro |
| 19 | Mis reportes | Tarjetas con cabecera por tipo, pie con estado y fecha, y respuesta en recuadro | Estado como etiqueta con icono (antes, texto con emoji); «Respuesta de la asociación» | Sin cambio | Vacío que explica cómo reportar |
| 20 | Inicio del productor | Saludo con municipio; franja maíz «Atender pedidos» sobre la rejilla si hay pendientes | Lo urgente va primero (antes, un detalle dentro del mosaico) | Acceso directo nuevo «Atender pedidos» | Verificado visible; alerta junto a lo urgente |
| 21 | Mis productos | Resumen de estados y «Publicar» en el encabezado (antes, siempre al pie) | Estados como etiquetas con icono | «Publicar» sube al encabezado | «Pendiente por sincronizar» en palabras; vacío que invita a publicar |
| 22 | Editar producto | Cajas «Precio y cantidad», «Cómo la ven los compradores» y estado de la publicación | Precio en tablilla en la cabecera; precio y cantidad antes que nombre y descripción | Sin cambio | Retirar con confirmación en variante de peligro; acciones con icono |
| 23 | Publicar | Cuatro secciones numeradas en tarjetas | El número pasa a verde con marca cuando la sección está completa | Sin cambio | Vista previa «Así se verá en el catálogo»; iconos en lugar de emojis de cámara; sección anunciada como «lista» |
| 24 | Pedidos recibidos | Igual que el 11 (componente compartido) | Igual que el 11 | Sin cambio | Igual que el 11; vacío «No tiene pedidos por atender» |
| 25 | Pedido del productor | Panel maíz para aceptar o rechazar; bloque del siguiente paso; cancelar y reportar al final | Acción principal destacada con icono | Sin cambio | «No rechazar» para salir del rechazo; «Confirmar rechazo» en variante de peligro; ayuda para cada paso |
| 26 | Chat (productor) | Igual que el 13 | Igual que el 13 | Sin cambio | Igual que el 13 |
| 27 | Reportar (productor) | Igual que el 9 | Igual que el 9 | Sin cambio | Igual que el 9 |
| 28 | Mis ventas | Indicadores en tarjetas que bajan de línea; «En curso» en franja maíz; gráfico con fila de lectura | Ingresos en tablilla grande; título del indicador encima del valor | Las barras ya no son botones pequeños: un toque elige la barra y dos flechas de 48 dp recorren días o meses | Lectura de la barra anunciada; productos más vendidos sin cortar |
| 29 | Mensajes (productor) | Igual que el 14 | Igual que el 14 | Sin cambio | Igual que el 14 |
| 30 | Avisos (productor) | Igual que el 17 | Igual que el 17 | Igual que el 17 | Igual que el 17 |
| 31 | Cuenta (productor) | Igual que el 15 | Igual que el 15, con el rol «Productor» | Sin cambio | Igual que el 15 |
| 32 | Perfil (productor) | Igual que el 16 | Igual que el 16 | Sin cambio | Igual que el 16 |
| 33 | Privacidad (productor) | Igual que el 18 | Igual que el 18 | Sin cambio | Igual que el 18 |
| 34 | Mis reportes (productor) | Igual que el 19 | Igual que el 19 | Sin cambio | Igual que el 19 |
| 35 | Panel del administrador | Cifras con icono en tarjetas; franja de asuntos pendientes entre las cifras y los mosaicos | Pendientes destacados (nuevo) | Sin cambio | «Hay N asuntos esperando su decisión» |
| 36 | Reportes | Tarjetas con icono, cuerpo y flecha; estado y repeticiones como etiquetas | Estado como etiqueta con icono (antes, texto verde) | Sin cambio | «Cargar más»; descripción sin cortar; vacío con icono |
| 37 | Revisar reporte | Reportado y reportante lado a lado si hay ancho; decisión en una tarjeta con borde verde | Cita «Palabras del reportante» con franja maíz | Sin cambio | Resultado en palabras («Contenido ocultado. …», antes el código de la API); suspensión en variante de peligro |
| 38 | Usuarios | Tarjetas con avatar, cuerpo y flecha; buscador con icono | Rol y «Suspendida» como etiquetas; sello de verificado | Sin cambio | Vacío con icono; los datos largos bajan de línea |
| 39 | Ficha del usuario | Cajas «Contacto», «Historial» y «Medidas» (antes, líneas sueltas) | Entregados, cancelados y en curso como tres cifras grandes; estado de la cuenta en una banda de color | Sin cambio | Suspender con confirmación en variante de peligro |
| 40 | Supresión de datos | Nota legal arriba; tarjetas con rol, estado y fechas | Estado en palabras (antes, el código); fecha límite en negrita | Título igual al del mosaico del panel («Supresión de datos») | Nota de la Ley 1581: plazo de 15 días hábiles |
| 41 | Bitácora | Línea de tiempo vertical (antes, lista plana) | Fecha, acción en negrita y resultado en color; los fallos, con alerta | Sin cambio | «Cargar más» de 50 en 50 (antes, tope fijo de 100); códigos en palabras (`textoDeCodigo`) |
