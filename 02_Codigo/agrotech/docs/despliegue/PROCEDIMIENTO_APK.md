# Procedimiento del APK firmado · AgroTech

| Campo | Valor |
|---|---|
| Objetivo | APK de Android firmado e instalable directamente en el teléfono, sin Google Play ni App Store |
| Compilación | **EAS Build Free**, en los servidores de Expo; no hace falta el ordenador del director para compilar |
| Perfil | `piloto` de `app/eas.json`: `distribution: internal`, `android.buildType: apk`, `autoIncrement` y `environment: preview` |
| Fuentes | Consultadas el 14-dic-2026:<br/>• https://docs.expo.dev/build-reference/apk/<br/>• https://docs.expo.dev/app-signing/managed-credentials/<br/>• https://docs.expo.dev/app-signing/app-credentials/<br/>• https://docs.expo.dev/eas/environment-variables/<br/>• https://expo.dev/pricing |
| Estado | Procedimiento listo. **No se ha compilado ningún APK**: es un paso del paquete de despliegue |

## 1. Requisitos previos (una sola vez)

| # | Paso | Quién | Herramienta |
|---|---|---|---|
| 1 | Cuenta personal de Expo; vincular el proyecto (`eas init` escribe `extra.eas.projectId` en `app.json`) | Director: alta e inicio de sesión. Claude: el cambio en `app.json` | `eas login` (director) y `eas init` |
| 2 | Proyecto personal de Firebase (plan Spark) con la app Android del paquete `com.imsebass.agrotech` (**D-4**); descargar `google-services.json` | Director | Consola de Firebase |
| 3 | Subir `google-services.json` a EAS como variable de **tipo archivo** `GOOGLE_SERVICES_JSON`, con visibilidad **secret**, en los entornos `preview` y `production` | Director | Panel de EAS («Environment variables») |
| 4 | Sustituir los marcadores `https://api-piloto.reemplazar.invalid` y `https://api.reemplazar.invalid` de `eas.json` por la URL real de Render (`https://<servicio>.onrender.com`) | Claude (PR) | Edición y pruebas (`configuracionCompilacion.test.js` exige `https://` sin ruta) |
| 5 | Decidir la decisión pendiente M-8 (D3): el plugin `expo-splash-screen` (pantalla de inicio). Sin él, la compilación usa la pantalla de serie | Director | Diálogo de instalación |

`app.config.js` ya lee `GOOGLE_SERVICES_JSON` (ruta del archivo que EAS pone en el servidor de compilación), y si no existe,
`app/google-services.json` en local. Ese archivo nunca se versiona.

## 2. Firma

- **Credencial gestionada por EAS** (recomendada). En la primera compilación, `eas build` ofrece **generar el almacén de claves de Android** y lo guarda en los servidores de Expo. Las compilaciones siguientes lo reutilizan.
- **Copia de seguridad del almacén de claves:** el director la descarga con `eas credentials` → Android → perfil → «Download credentials from EAS to credentials.json». Esa copia se guarda **fuera del repositorio**, en el gestor de contraseñas del director.
  - Sin ese almacén no se puede publicar una actualización que se instale encima del APK anterior.
- **Alternativa:** almacén local con `credentials.json` y `"credentialsSource": "local"`. **No se usa**, porque obligaría a manejar el almacén en un ordenador. Si algún día hiciera falta, `credentials.json` y el `.jks` irían en `.gitignore` y nunca en el repositorio.
- Comprobación de que no hay secretos versionados: `git ls-files | Select-String -Pattern '\.jks$|\.keystore$|credentials\.json$|google-services\.json$'` debe devolver vacío.

## 3. Variables: públicas frente a secretas

| Variable | Dónde | Tipo | Nota |
|---|---|---|---|
| `EXPO_PUBLIC_API_URL` | `eas.json` (`env` del perfil) | **Pública**: queda dentro del APK | Solo la URL https de la API. La prueba `configuracionCompilacion.test.js` impide añadir otras `EXPO_PUBLIC_*` y cualquier llave |
| `GOOGLE_SERVICES_JSON` | Variable de entorno de EAS (archivo, **secret**) | Secreta en el sentido de EAS (el archivo identifica la app de Firebase) | Nunca en el repositorio |
| Llaves de Wompi, JWT, BD, SMTP y FCM de servidor | **Solo en Render** | Secretas | La app no las necesita: el pago se firma en la API |

## 4. Compilación

```powershell
# Desde app/ (con eas-cli instalado; npx está vedado por el guardián)
eas build --platform android --profile piloto
```

- **Antes de compilar**, en `app/eas.json`:
  - no debe quedar ningún marcador `reemplazar.invalid`;
  - la URL debe responder: `https://<servicio>.onrender.com/api/v1/salud` devuelve 200.
- **Duración:** la cola Free es de baja prioridad (esperas de 90 min o más en horas pico) y cada compilación tiene un máximo de 45 min.
- **Créditos:** el plan Free da hasta 15 compilaciones de Android.
- **Resultado:** enlace de descarga del APK y código QR en el panel de EAS. El APK se instala desde el navegador del teléfono, con el permiso «instalar apps de origen desconocido».

## 5. Lista de comprobación en el teléfono físico

| # | Comprobación | Cómo | Cubre |
|---|---|---|---|
| T-1 | Instala y abre sin la pantalla de Metro ni de Expo Go | Abrir la app con datos móviles | Independencia de Metro y Expo Go |
| T-2 | Registro e inicio de sesión contra la API de Render (el primer acceso puede tardar unos 60 s por el arranque en frío) | Crear una cuenta de prueba | Autenticación y HTTPS |
| T-3 | **SQLCipher activo** (M-4): la base local `agrotech-local.db` no se lee sin la clave | Con `adb` en el dispositivo de pruebas: copiar el archivo de la app (`run-as`) y comprobar que `sqlite3` no lo abre. Si no se puede, queda NO VERIFICADO | SEG-05 |
| T-4 | Publicar un producto **con foto de la cámara** y verla desde otro teléfono | Productor y consumidor | Fotos en Neon Object Storage (B-7) |
| T-5 | Cambiar la foto de perfil y verla | Perfil | ERR-52 |
| T-6 | «Cerca de mí» pide la ubicación «mientras se usa» y ordena por distancia | Consumidor | Geolocalización y PostGIS |
| T-7 | Chat en tiempo real entre dos teléfonos | Pedido con mensajes | WebSocket `wss` (B-11) |
| T-8 | Aviso push con la app **cerrada** al recibir un pedido; ningún aviso con datos personales tras cerrar la sesión (M-5) | Productor con la app cerrada | FCM (B-8) |
| T-9 | Pago en **Wompi Sandbox** con la tarjeta de prueba de Wompi; vuelta a `agrotech://consumidor/pago` y estado actualizado | Consumidor | Pagos y retorno (M-7) |
| T-10 | Modo avión: crear un pedido sin señal y ver que se envía solo al volver la red | Consumidor | Sincronización sin conexión (CU-17) |
| T-11 | Actualizar: instalar el siguiente APK encima del anterior sin desinstalar | Segunda compilación | Firma estable y `autoIncrement` |

Los resultados se registran en el informe del paquete de despliegue, con capturas sin datos personales.

## 6. Lo que no se hace
- No se publica en Google Play ni en App Store (el perfil `produccion` genera un AAB y queda para el futuro, sin uso).
- No se versionan `google-services.json`, el almacén de claves, `credentials.json` ni ninguna llave.
- No se usan Expo Go ni Metro para el APK final.
