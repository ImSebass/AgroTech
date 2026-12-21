# Revisión local de AgroTech (AT-08-001)

Un solo comando levanta, en este equipo, una copia completa de AgroTech con datos ficticios para probar los tres roles.
Cuando se detiene, retira todo lo que creó.

## Requisitos

- Docker en marcha (Docker Engine en Linux o Docker Desktop en Windows), con la imagen `postgis/postgis:17-3.5` ya descargada (el comando usa `--pull never` y no
  descarga nada).
- Las dependencias de `api/` y `app/` ya instaladas (`npm ci`).
- Libres los puertos 4100 (API), 4101 (pago simulado), 5436 (base de datos) y 8100 (web), solo en 127.0.0.1.

## Uso

Desde `02_Codigo/agrotech`, igual en Linux y en Windows:

```bash
node revision/iniciar.js
```

Tarda uno o dos minutos, porque exporta la app web. Después imprime la tabla de cuentas y la dirección
**http://127.0.0.1:8100**. Para ver la vista de teléfono, abra las herramientas de desarrollo del navegador y elija
412 px de ancho.

**Ctrl+C** detiene la API, la web, el simulador y el contenedor, borra la carpeta temporal y comprueba que los puertos
quedan libres.

| Rol | Correo | Contraseña |
|---|---|---|
| Productores | `rosa@`, `luis@`, `marta@` y `jorge@agrotech-demo.test` | `cosecha2026` |
| Consumidores | `andres@` y `maria@agrotech-demo.test` | `cosecha2026` |
| Administrador | `admin@agrotech-demo.test` | `moderar2026` |

Todas las cuentas son ficticias y solo existen en la base temporal de esa ejecución.

## Qué datos encontrará

- **Publicaciones.** Siete publicaciones con fotografías reales de referencia (Wikimedia Commons y Pexels, con licencia
  libre): la yuca de Jorge está pausada y el tomate de Marta está agotado. Son fotos de demostración, no de la cosecha
  publicada, y cada descripción lo indica; las fotos con licencia CC llevan la atribución en la descripción. Fuentes,
  autores y licencias: `docs/diseno/FOTOGRAFIAS_DEMO.md`. Las fotos se sirven desde la API local: la app no carga
  ninguna imagen de internet.
- **Pedidos y pagos:**
  - pedidos en los cinco estados: pendiente, aceptado, en camino, entregado y cancelado;
  - tres pagos en línea: aprobado (Andrés, café), rechazado (María, mora) y pendiente (Andrés, plátano).
- **Comunicación.** Chat entre comprador y productor, una calificación con comentario y avisos en la bandeja.
- **Moderación.** Dos reportes abiertos: uno por precio abusivo del tomate y otro por publicación engañosa de la cebolla.
  Rosa ya está verificada y los demás productores esperan verificación.

## Qué puede probar

| Rol | Recorrido |
|---|---|
| Consumidor | Buscar y filtrar, ver un producto y sus opiniones, usar el carrito, confirmar un pedido, pagar en línea con el simulador, usar el chat, calificar, reportar, ver los avisos, el perfil y la privacidad |
| Productor | Publicar, editar el precio y la cantidad, pausar, reactivar o retirar, aceptar o rechazar pedidos, cambiar el estado de la entrega, ver las ventas, usar el chat y ver los avisos |
| Administrador | Ver el panel, revisar reportes y decidir sobre ellos, verificar productores, suspender y reactivar cuentas, ver las solicitudes de supresión y la bitácora |

### Pago simulado

El botón «Pagar en línea» abre la página del simulador en 127.0.0.1:4101, en una pestaña aparte. La pestaña de
AgroTech sigue abierta detrás. El simulador no es Wompi y no cobra dinero.

- **Qué hace el simulador:**
  - comprueba la llave pública, la referencia, el monto, la firma de integridad y el vencimiento que firmó la API;
  - ofrece «Aprobar el pago», «Rechazar el pago» o «Dejarlo pendiente»;
  - envía a la API el evento firmado, igual que haría Wompi;
  - muestra el resultado y el botón «Cerrar y volver a AgroTech», que cierra la pestaña del pago. Si el navegador no
    deja cerrarla, ciérrela a mano y vuelva a la pestaña de AgroTech.
- **Qué hace la app:** no decide sola que el pago está aprobado. Lo confirma con la API (`verificar`), que a su vez
  consulta al simulador con la llave privada ficticia. El pedido muestra «Pagado en línea», «El pago no pasó» o
  «Pago pendiente» según responda el servidor, y se actualiza solo cuando llega el resultado (ERR-46).
- **No abra AgroTech en la pestaña del pago.** La app web guarda su copia local en un archivo que solo una pestaña
  puede usar a la vez. Una segunda pestaña no puede abrirlo y vuelve a la bienvenida (ERR-45). Por eso el enlace
  «Abrir AgroTech de nuevo» del simulador es solo para quien ya cerró la pestaña de AgroTech.

## Aislamiento y seguridad

- **Base de datos.** Un contenedor propio, `agrotech-revision-pg`:
  - lleva la etiqueta `agrotech.revision=1`, guarda los datos en `tmpfs` y se crea con `--rm`;
  - solo escucha en 127.0.0.1:5436;
  - su contraseña es aleatoria en cada ejecución.
  - Nunca toca `agrotech-pg`, sus volúmenes ni las bases `agrotech_dev`, `agrotech_test` y `agrotech_e2e`.
- **Arranque seguro.**
  - El comando no arranca si algún puerto está ocupado.
  - Tampoco arranca si ya existe un contenedor con ese nombre sin la etiqueta.
  - Si quedó uno propio de una ejecución interrumpida, pide retirarlo con `--detener`.
- **Red.** La API arranca precargada con `aislar-red.cjs` y `revision/proteccion.cjs`. Por eso:
  - cualquier conexión hacia fuera de este equipo se rechaza, incluidos Wompi y Firebase;
  - si el proceso principal desaparece, la API se cierra sola.
- **Secretos.**
  - El JWT y los secretos de Wompi son aleatorios y ficticios, con el prefijo `revision_`.
  - El correo se escribe en archivos y FCM queda desactivado.
- **Archivos temporales.** La web exportada, las fotos, el correo y los registros van a una carpeta
  `agrotech-revision-*` del directorio temporal.
  - Al salir con Ctrl+C se borra la carpeta de esa ejecución.
  - `--detener` borra las que quedaron de ejecuciones interrumpidas (ver «Si algo queda a medias»).
  - No se borra nada fuera de las carpetas con ese prefijo.

## Comprobación automática

```bash
node revision/iniciar.js --comprobar <carpeta>
```

Arranca el entorno y comprueba:

- la salud de la API y el inicio de sesión de los tres roles;
- la web y las fotos;
- los datos para moderar y los tres pagos sembrados;
- tres pagos simulados de punta a punta (aprobado, rechazado y pendiente);
- que los puertos no responden desde las direcciones de la red local.

Después se detiene y comprueba la parada limpia y que Docker no ha cambiado fuera de su contenedor. Escribe
`comprobar.json` y `docker_antes_despues.txt` en la carpeta indicada.

## Si algo queda a medias

```bash
node revision/iniciar.js --detener
```

Sirve si la revisión se cerró sin Ctrl+C, por ejemplo al cerrar la ventana. Retira dos cosas:

- **El contenedor con la etiqueta `agrotech.revision=1`.** Si con ese nombre hay otro contenedor que no es de la revisión,
  no lo toca y lo avisa.
- **Las carpetas `agrotech-revision-*` que quedaron en el directorio temporal.** Solo lo hace si no hay ninguna revisión en
  marcha, es decir, si ningún puerto de la revisión está en escucha.

No toca nada más.

## Problemas frecuentes

| Síntoma | Causa | Qué hacer |
|---|---|---|
| «Puertos ocupados: …» y no arranca | Otra revisión sigue en marcha, o un programa usa ese puerto | Cierre la otra ventana con Ctrl+C. Si no queda ninguna, cierre el programa que use el puerto y vuelva a intentarlo |
| Falla el arranque del contenedor con un error de Docker | Docker está cerrado o todavía arrancando | En Linux, `sudo systemctl start docker`. En Windows, abra Docker Desktop y espere. Después repita el comando |
| Docker dice que no encuentra la imagen `postgis/postgis:17-3.5` | La imagen no está descargada: el comando usa `--pull never` y no descarga nada | Hay que descargar la imagen aparte; el comando nunca hace `docker pull` |
| «Quedó el contenedor de una revisión anterior» | Una ejecución anterior se interrumpió | Ejecute `--detener`, que lo retira solo si lleva la etiqueta de la revisión |
| «Existe un contenedor … que no es de la revisión» | Otro contenedor usa el nombre `agrotech-revision-pg` | El comando no lo toca: renómbrelo o retírelo usted |
| La API no responde al arrancar | La base todavía no acepta conexiones (PostgreSQL responde `57P03`, «the database system is starting up») o la API terminó con un error | El comando lo dice y muestra las últimas líneas del registro de la API; después retira todo. Repita el comando |
| Al recargar el navegador en una pantalla interna se vuelve al inicio del rol | La app restaura la sesión antes de abrir la ruta | Es el comportamiento actual, no un fallo de la revisión: navegue de nuevo desde el inicio |
| Tras recargar, la página se recarga sola una o dos veces y aparece `[base local] … se recarga` en la consola | La copia local del navegador seguía ocupada por la página anterior (ERR-31) | Es la recuperación prevista: como mucho 3 recargas seguidas, sin borrar datos. Si persiste, cierre otras pestañas de la app y vuelva a entrar |
| Al abrir AgroTech en una segunda pestaña, se recarga tres veces y queda en la bienvenida | La primera pestaña sigue usando la copia local; la segunda no la puede abrir y no restaura la sesión (ERR-45) | Use una sola pestaña de AgroTech. Cierre la segunda y vuelva a la primera; si la cerró, entre de nuevo con su cuenta |
| Windows pregunta por el cortafuegos | Un proceso abre un puerto | Puede cancelar: todo escucha solo en 127.0.0.1 y no necesita permisos de red. |
| Cerró la ventana sin Ctrl+C | El contenedor y la carpeta temporal quedan | Ejecute `--detener` |

## Qué queda para el APK (Android)

Esta revisión es la versión web de la app en un navegador. Algunas comprobaciones solo se pueden hacer con el APK instalado
en un teléfono Android (actividad 14):

- el tamaño de letra del sistema (escalado nativo) y los objetivos táctiles en una pantalla real;
- la base local cifrada con SQLCipher (en la web no se cifra);
- los enlaces profundos de vuelta desde el pago y desde los avisos;
- las notificaciones push (en la revisión FCM está desactivado);
- la cámara y la galería al publicar, y el GPS de «Cerca de mí»;
- el funcionamiento sin señal con la red real del teléfono.

La recuperación de ERR-31 solo existe en la web: en Android la app no recarga nunca la pantalla por este motivo.

## Expo Go y conservación de datos

La revisión web conserva la base efímera con escucha en 127.0.0.1. Su aislamiento está en `revision/aislar-red.cjs`, junto al ejecutor. Para la demo en Android y el reinicio con datos persistentes, consulte [Expo Go por Wi-Fi](../demo/DEMO_EXPO_GO.md).
