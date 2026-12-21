# Demostración con Expo Go en la red local

AgroTech corre en el computador y el teléfono la abre con **Expo Go** por la misma red Wi-Fi.
Use solo datos ficticios.

## Qué se necesita

| Dónde | Qué |
|---|---|
| Computador con Linux | Node.js 22.13 o superior, Docker Engine en marcha y la imagen `postgis/postgis:17-3.5` |
| Computador con Windows | Lo mismo, con PowerShell 7 y Docker Desktop abierto |
| Teléfono Android | **Expo Go** compatible con SDK 58 |
| Red | Teléfono y computador en la **misma Wi-Fi**. Si es una red de invitados con aislamiento de clientes, use el punto de acceso del teléfono |

## Arranque (un comando)

Instale antes las dependencias ([entorno local](../desarrollo/ENTORNO_LOCAL.md)). Desde `02_Codigo/agrotech`:

```bash
./demo/iniciar-agrotech.sh                                                   # Linux
```

```powershell
pwsh -NoProfile -File .\demo\Iniciar-AgroTech.ps1 -DatosTemporales           # Windows
```

Con estos comandos los datos son **temporales**: se borran al pulsar Ctrl+C. Para conservarlos entre arranques, vea
[Parada y datos](#parada-y-datos).

El script comprueba los requisitos, la red, Docker, la imagen y las dependencias. Después arranca la base de demostración
(accesible solo desde el computador), las migraciones, los datos ficticios con sus fotos, la API, el WebSocket, el simulador de
pagos y Expo. Al final muestra las cuentas y el **código QR**. Tarda entre uno y dos minutos.

- La **IP se detecta en cada arranque**: si cambia de red, solo vuelva a ejecutar el comando.
- Con varias redes (Wi-Fi y cable), elija una con `--ip 192.168.1.23` en Linux o `-Ip 192.168.1.23` en Windows.
- **Cortafuegos.** En Windows, si pregunta por Node.js, permita **solo «Redes privadas»**. En Linux, si el teléfono no
  conecta, abra los puertos 4100, 4101 y 8081 solo para su red; con `ufw`, por ejemplo:
  `sudo ufw allow from 192.168.1.0/24 to any port 4100,4101,8081 proto tcp`.
- Deje la ventana abierta durante toda la demostración.

## En el teléfono

1. Abra Expo Go y pulse **Scan QR code**. Escanee el código del terminal.
2. Si no lo lee: en Expo Go, **Enter URL manually**, y escriba la dirección `exp://…:8081` que muestra el terminal.
3. La primera carga tarda unos segundos (Expo compila la app para el teléfono). Las siguientes son inmediatas.

### Validación física en Android

1. Pruebe el chat, el registro y el formulario de producto con el teclado abierto. Desplace el contenido hasta el botón principal y cierre el teclado con el gesto o botón de retroceso.
2. Pruebe cámara y galería con una imagen de prueba. Compruebe el aviso si deniega el permiso. Permita el acceso y publique. Confirme que la publicación está activa y aparece la foto.
3. Con almacenamiento persistente, cree un usuario ficticio y una publicación. Detenga la demo, vuelva a iniciarla y compruebe que puede acceder con la cuenta y que se conservan la publicación y la foto.
4. Abra un chat o un pedido en dos sesiones para comprobar el tiempo real. Con la app abierta, revise el aviso local. Pruebe el retorno del pago simulado.
5. Repita el caso de teclado con una fuente más grande y, si dispone de otro dispositivo, con diferente tamaño de pantalla. Registre versión de Android, modo de navegación, teclado y resultado.

## Cuentas ficticias

Todas existen solo en la base de la demostración.

| Rol | Correo | Contraseña |
|---|---|---|
| Productora (verificada) | `rosa@agrotech-demo.test` | `cosecha2026` |
| Productores | `luis@`, `marta@`, `jorge@agrotech-demo.test` | `cosecha2026` |
| Consumidor | `andres@agrotech-demo.test` | `cosecha2026` |
| Consumidora | `maria@agrotech-demo.test` | `cosecha2026` |
| Administradora | `admin@agrotech-demo.test` | `moderar2026` |

## Guion sugerido

1. **Consumidor** (Andrés): catálogo con fotos, filtros, ficha de producto, carrito y confirmar pedido con **pago en línea**.
2. **Pago simulado**: se abre la página del simulador. Pulse *Aprobar el pago* y el teléfono vuelve solo a AgroTech, que
   muestra «Pago aprobado» tras verificarlo con la API. Las opciones *Rechazar* y *Dejarlo pendiente* también funcionan.
3. **Productor** (Rosa, en el mismo teléfono tras cerrar sesión o en un segundo teléfono): el pedido nuevo aparece al
   instante. Acéptelo y despáchelo, y use el chat del pedido.
4. **Avisos**: con la app abierta, cada aviso (pedido nuevo, aceptado, mensaje) aparece como notificación del teléfono y
   en la bandeja «Avisos».
5. **Administradora**: panel con reportes abiertos, productores por verificar y usuarios.

Con dos teléfonos (consumidor y productor a la vez) el tiempo real y el chat se ven mejor.

## Parada y datos

- **Parar:** pulse **Ctrl+C** en la ventana de arranque y espere el cierre limpio.
- **Se cerró la ventana sin Ctrl+C:** ejecute `./demo/detener-agrotech.sh` en Linux, o
  `pwsh -NoProfile -File .\demo\Detener-AgroTech.ps1` en Windows.
- **Conservar los datos entre arranques:** `--persistente` en Linux, o el script de Windows sin `-DatosTemporales`. Solo
  funciona en un equipo donde ese almacenamiento ya se activó. El volumen de Docker y la carpeta privada
  `revision/.datos-demo/` van juntos, contienen claves y **no viajan con Git**. En un equipo nuevo use datos temporales.

## Seguridad de la demostración

- PostgreSQL escucha solo en `127.0.0.1:5436`, con una contraseña local aleatoria. No es accesible desde la red.
- La API (puerto 4100) y el simulador (4101) escuchan solo en la IP privada elegida, no en todas las interfaces. La API
  no puede conectarse a Internet: Wompi y Firebase son inalcanzables aunque una variable quedara mal puesta.
- El simulador **no es Wompi** y no mueve dinero. Valida la firma de integridad que genera la API y envía un evento firmado,
  igual que Wompi. El resultado lo decide la API.
- Expo (Metro, puerto 8081) sirve el código de la app a la red local, como en cualquier desarrollo con Expo. No contiene
  secretos: solo la dirección de la API.
- Con almacenamiento persistente, la clave del JWT se conserva para que la sesión sobreviva al reinicio. Las llaves del simulador son ficticias.

## Limitaciones de Expo Go frente al APK

La versión de producción (APK) no cambia: estas adaptaciones solo se activan cuando la app detecta que corre en Expo Go.

| Función | En Expo Go | En el APK |
|---|---|---|
| Base local del teléfono | En **memoria**: el carrito, la cola sin conexión y las copias duran mientras la app está abierta. No se guarda nada sin cifrar | SQLCipher obligatorio, con fallo cerrado |
| Push con la app cerrada (FCM) | No existe en Expo Go: los avisos llegan como **notificaciones locales** con la app abierta, y siempre en «Avisos» | Push de FCM |
| Retorno del pago | `exp://<IP>:8081/--/consumidor/pago` | `agrotech://consumidor/pago` |
| Enlaces `agrotech://` desde fuera | No disponibles | Disponibles |
| Sesión | En el almacén seguro del teléfono, como en el APK | Igual |
| Iconos y fuentes | Se cargan desde el paquete de Expo al abrir la app. La primera carga puede tardar unos segundos | Incluidos en el APK |
| Red | Solo funciona con el computador encendido, el script abierto y el teléfono en la misma red local | Servidor en la nube (despliegue aplazado) |
| Diseño, fotos, navegación, chat y tiempo real | Idénticos | Idénticos |

## Si algo falla

| Síntoma | Qué hacer |
|---|---|
| El teléfono no abre la app o se queda «cargando» | Compruebe que el teléfono y el computador están en la **misma Wi-Fi**. Las redes de invitados o de la universidad suelen aislar los equipos entre sí; en ese caso active el **punto de acceso del teléfono**, conecte el computador a él y vuelva a ejecutar el arranque. Si Windows preguntó por el Firewall, debió permitirse en «Redes privadas»; si la red figura como **pública**, el script lo avisa |
| Hay varias redes y el código QR lleva una IP que el teléfono no alcanza | Vuelva a arrancar con `--ip` (Linux) o `-Ip` (Windows) y la IP de la Wi-Fi compartida con el teléfono. El script muestra las IP candidatas |
| Cambió de red (por ejemplo, al llegar a la sala) | Ctrl+C y vuelva a ejecutar el arranque: la IP se detecta de nuevo. Escanee el código QR nuevo |
| No se puede iniciar sesión o aparece un aviso sobre el cifrado de datos | Recargue la app: agite el teléfono y elija **Reload**, o pulse **r** en la ventana. Si persiste, cierre Expo Go del todo y vuelva a escanear el código QR. Use las cuentas de la tabla |
| «Puertos ocupados» al arrancar | Quedó otra demostración abierta: ciérrela con Ctrl+C. Si no hay ninguna, ejecute el script de parada y vuelva a arrancar |
| «Docker no responde» o «falta la imagen» | En Linux, `sudo systemctl start docker`. En Windows, abra Docker Desktop y espere a que diga *Engine running*. La imagen se descarga una vez con `docker pull postgis/postgis:17-3.5` |
| Expo Go dice «Project is incompatible with this version of Expo Go» | Actualice Expo Go desde Play Store: el proyecto usa el SDK 58 |
| El pago simulado no vuelve a la app | Pulse «Volver a AgroTech» en la página del simulador; si no vuelve, regrese a Expo Go y pulse **Verificar pago** en el pedido |

## Comprobación automática

`node revision/iniciar.js --expo-go --comprobar <carpeta>` arranca todo y lo verifica desde la IP de la red:
- salud de la API, los tres roles y el catálogo con las fotos servidas en la IP;
- WebSocket, pedido nuevo en tiempo real y los tres resultados del pago simulado con retorno `exp://`;
- aceptación con su aviso y el chat;
- el manifiesto y el paquete de Android que pide Expo Go;
- que la base no esté expuesta, y que la API y el simulador solo escuchen en la IP elegida;
- la parada limpia y que Docker no tenga cambios ajenos.

Escribe el resultado en `comprobar.json`. La prueba en un teléfono real se hace a mano.
