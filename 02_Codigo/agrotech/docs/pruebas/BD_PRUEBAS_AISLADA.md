# Base de datos de pruebas aislada

Las pruebas de la API se dividen en dos proyectos de Jest (`api/jest.config.js`):

| Proyecto | Comando | ¿Necesita PostgreSQL? |
|---|---|---|
| `unit` | `npm run test:unit` | No. Si falta `DATABASE_URL_TEST`, se usa un destino que nunca resuelve (`.invalid`), así que una conexión accidental falla de forma visible |
| `integration` | `npm run test:integration` | Sí: PostgreSQL 17 con PostGIS, aislada y desechable |

`npm test` ejecuta los dos.

Las pruebas de integración vacían tablas. Para que nunca alcancen una base de datos real, `tests/setup-integracion.js` solo
acepta servidores locales (`localhost`, `127.0.0.1` o `::1`) y bases cuyo nombre contenga «test» o «prueba». Si no se
cumple, se detiene con un error explicativo.

## Opción 1: contenedor desechable (Docker)

```powershell
docker run --rm -d --name agrotech-bd-pruebas -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=agrotech_test -p 127.0.0.1:55432:5432 postgis/postgis:17-3.5
```

```powershell
$env:NODE_ENV = 'test'; $env:DATABASE_URL_TEST = 'postgres://postgres:postgres@127.0.0.1:55432/agrotech_test'
```

Desde `02_Codigo/agrotech/api`:

```powershell
npm run migrate
```

```powershell
npm test
```

Al terminar, el contenedor se borra solo al detenerlo (`--rm`):

```powershell
docker stop agrotech-bd-pruebas
```

La contraseña `postgres` solo sirve para este contenedor efímero. El contenedor publica el puerto únicamente en `127.0.0.1`.

## Opción 2: GitHub Actions

`ci.yml` levanta el mismo servicio `postgis/postgis:17-3.5`, aplica las migraciones y ejecuta `npm test -- --ci` en cada
push a una rama `work/at-*` y en cada PR hacia `main`. Es el entorno de referencia y no depende de ningún equipo personal.

## Nunca
- Apuntar `DATABASE_URL_TEST` a la base de datos de producción o a cualquier base en la nube: el arranque de las pruebas
  lo rechaza.
- Guardar `DATABASE_URL_TEST` con credenciales reales en el repositorio. `api/.env` está ignorado por git.
