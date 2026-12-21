# Desarrollo y pruebas locales

AgroTech se desarrolla igual en Linux y en Windows. Ejecute los comandos desde `02_Codigo/agrotech`.

## Preparar un equipo nuevo

| Herramienta | Versión | Comprobación |
| --- | --- | --- |
| Git | Cualquiera reciente | `git --version` |
| Node.js con npm | 22.13 o superior | `node -v` |
| Docker | Docker Engine en Linux, Docker Desktop en Windows | `docker info` |
| PowerShell (solo Windows) | 7 o superior | `pwsh -v` |
| Expo Go en el teléfono | Compatible con SDK 58 | — |

En Linux, `docker info` debe funcionar **sin `sudo`**. Si no, añada su usuario al grupo `docker` y vuelva a iniciar sesión:

```bash
sudo usermod -aG docker "$USER"
```

Instale las dependencias y descargue una vez la imagen de la base de datos:

```bash
npm --prefix api ci
npm --prefix app ci
npm --prefix e2e ci
docker pull postgis/postgis:17-3.5
```

### Qué no viaja con Git

El repositorio no incluye `node_modules`, los archivos `.env`, las credenciales, las fotos subidas ni las bases de datos. Para la demostración no hace falta copiar nada: el lanzador genera su configuración. No copie `node_modules` entre equipos: en Linux instale siempre con `npm ci`.

## Modalidades

| Objetivo | Linux | Windows |
| --- | --- | --- |
| Teléfono con Expo Go y datos temporales | `./demo/iniciar-agrotech.sh` | `pwsh -NoProfile -File .\demo\Iniciar-AgroTech.ps1 -DatosTemporales` |
| Lo mismo, con IA simulada | `./demo/iniciar-agrotech.sh --ia-simulada` | Añada `-IASimulada` |
| Elegir la red del teléfono | `--ip 192.168.1.23` | `-Ip 192.168.1.23` |
| Solo en el navegador | `./demo/iniciar-agrotech.sh --web` | `node revision/iniciar.js` |
| Ver las cuentas de una demo activa | `./demo/iniciar-agrotech.sh --cuentas` | `-Cuentas` como único parámetro |
| Limpiar una ejecución interrumpida | `./demo/detener-agrotech.sh` | `pwsh -NoProfile -File .\demo\Detener-AgroTech.ps1` |

La diferencia principal está en los datos: el script de Linux usa datos temporales salvo que indique `--persistente`; el de Windows usa los persistentes salvo que indique `-DatosTemporales`. El almacenamiento persistente solo funciona en un equipo donde ya se activó. No copie volúmenes ni credenciales de otra máquina para preparar una demo nueva.

La demo expone los servicios en la interfaz privada seleccionada. La [guía de la demostración](../demo/DEMO_EXPO_GO.md) explica el uso en el teléfono, el cortafuegos y los problemas frecuentes.

## API independiente

Prepare un servidor PostgreSQL 17 con PostGIS en un contenedor desechable o una base independiente. Use la plantilla `api/.env.example` para definir `DATABASE_URL`, una firma local y las demás opciones de desarrollo. El lanzador genera la configuración de sus demos automáticamente. Para la API aislada, configure en la terminal los valores correspondientes a la base nueva y ejecute:

```bash
npm --prefix api run migrate
npm --prefix api start
```

Para aplicar el esquema de asistencia en esa base aislada, configure `MIGRATIONS_DIR` con la ruta absoluta resuelta de `db/asistencia` antes de ejecutar una segunda migración. Retire la variable al terminar. Para una demostración reproducible de autenticación, catálogo e IA simulada, use el lanzador, que prepara la cuenta administrativa y las muestras. Los datos de demostración solo se deben sembrar en una base nueva y desechable.

La app puede apuntar a una API local mediante `EXPO_PUBLIC_API_URL`. Desde `app/`, `npm start` arranca Expo Go y `npm run web` inicia la variante web. Para un teléfono físico use la dirección privada de la API y verifique la configuración CORS permitida por el entorno.

## Asistencia opcional

Los perfiles predeterminados y simulados funcionan sin credenciales de Cloudflare. Para el modo real autorizado, ejecute en Windows `demo/Configurar-IA.ps1` para introducir `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN` directamente en el entorno privado del backend. Use `-DatosTemporales -IAReal` para su verificación aislada. En Linux todavía no hay un script equivalente: use la IA simulada. El proveedor usa FLUX.1 Schnell para imágenes y Llama 3.3 70B Instruct para texto. Mantenga las credenciales fuera de Git, incluidas las evidencias de prueba.

## Pruebas y exportaciones

- `npm --prefix api run test:unit` y `npm --prefix app test -- --runInBand` ejecutan las suites sin credenciales reales.
- Establezca `DATABASE_URL_TEST` hacia una base PostGIS desechable en localhost cuyo nombre incluya `test` o `prueba`. Ejecute `npm --prefix api run test:integration`.
- Establezca `E2E_DATABASE_URL` hacia otra base de prueba y `E2E_IA_SIMULADA=1` para cubrir la publicación inteligente sin proveedor remoto. Instale Chromium con `npx playwright install --with-deps chromium` desde `e2e/` (en Linux pide `sudo` para las bibliotecas del sistema). Después ejecute `npm --prefix e2e run preparar`, `npm --prefix e2e test` y `npm --prefix e2e run banco`. Use la configuración local, sin proporcionar una URL externa.
- `node --test revision/*.test.js` comprueba el entorno local. `node revision/iniciar.js --comprobar-persistencia <directorio-privado> --ia-simulada` comprueba migraciones, datos y reinicios con un volumen propio del ensayo.
- Con dependencias instaladas, desde `app/` use `npx --no-install expo export --platform android`, `--platform ios` o `--platform web` para generar paquetes JavaScript. El entorno habitual usa Expo Go. La generación de APK, AAB o builds de desarrollo tiene otro alcance.

## Cierre

Pulse **Ctrl+C** en la terminal donde inició la demo y espere a que el lanzador cierre los servicios y PostgreSQL. Si la ejecución quedó interrumpida, use el script de parada de su sistema y conserve la misma modalidad de IA si usó la real. La recuperación de una instancia persistente requiere una copia privada, verificación del volumen y sus medios, y una restauración aislada.
