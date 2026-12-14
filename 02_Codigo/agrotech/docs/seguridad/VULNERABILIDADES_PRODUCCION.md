# Vulnerabilidades de dependencias: desarrollo frente a producción

Fecha: 2026-12-14. Fuentes: `npm audit` de cada proyecto y el indicador `dev`/`devOptional` de cada paquete en su
`package-lock.json` (lockfileVersion 3).

## Resumen

| Proyecto | Avisos | High / Critical | Llegan a producción |
|---|---|---|---|
| `api` | 18 Moderate | 0 | **0**: todos son `dev: true` (cadena de Jest). El servidor se instala con `npm ci --omit=dev` |
| `app` | 22 Moderate | 0 | **0 en el APK**. 21 son `dev`/`devOptional` (Jest y `jest-expo`). Uno, `minimatch` 10.2.6, es dependencia de `expo` a través de `@expo/fingerprint`, que solo se ejecuta al compilar |
| `e2e` | 0 | 0 | No se despliega |

## Detalle

### Cadena de Jest (api y app): solo desarrollo
- **Paquetes afectados:**
  - `glob` ≤ 14.0.5, en tres avisos: GHSA-3g3m-2fjr-6pw4, GHSA-qxr8-q827-836c y GHSA-c6wh-w8c3-cv3g;
  - `minimatch` 7.0.0–11.0.7 (GHSA-g3hv-75wg-m249 y GHSA-c859-jr93-m5j4), a través de `test-exclude`,
    `babel-plugin-istanbul`, `@jest/transform`, `@jest/reporters`, `jest-config`, `jest-runtime`, `jest-snapshot` y
    `jest-expo` (app).
- **Uso:** solo intervienen al ejecutar las pruebas en un equipo o en la CI, con patrones que define el propio proyecto.
- **Corrección propuesta por npm:** `npm audit fix --force` bajaría a `jest@30.4.2` (cambio incompatible) o a
  `expo@52` (en la app, retroceso de dos versiones mayores del SDK). Está prohibida y no se aplica.
- **Seguimiento:** Dependabot (grupos `api-desarrollo` y `app-dependencias` de `.github/dependabot.yml`, o los de seguridad)
  propondrá la versión de Jest que corrija la cadena.

### `minimatch` 10.2.6 en la app: solo en la compilación
- **Ruta:** `expo` → `@expo/fingerprint` (`minimatch: ^10.2.6`).
- **Uso:** `@expo/fingerprint` calcula la huella del proyecto nativo durante `expo prebuild` y en EAS Build.
- **Por qué no llega al APK:** Metro solo empaqueta los módulos que importa el código de la app, y la app no importa
  `@expo/fingerprint`.
- **Riesgo:** el ataque exige patrones de glob controlados por un atacante (denegación de servicio por amplificación). Aquí
  los patrones son del proyecto. Riesgo residual **despreciable**.
- **Corrección:** con el rango `^10.2.6` no hay versión corregida, así que habrá que esperar a una versión de `expo` o de
  `@expo/fingerprint` que la incluya. Forzar `minimatch@11` con `overrides` saldría de la versión que admite
  `@expo/fingerprint` y no se hace.
- **Seguimiento:** en la siguiente actualización del SDK de Expo, que es una tarea deliberada. Dependabot (`app-seguridad`)
  la propondrá antes si `@expo/fingerprint` publica una versión corregida dentro del rango del SDK.

## Conclusión
- No hay ningún aviso High o Critical.
- Ninguna vulnerabilidad conocida afecta al servidor de producción ni al código empaquetado en el APK.
- Las Moderate de desarrollo y compilación quedan justificadas y en seguimiento.
- Se revisa de nuevo antes de cada despliegue (`npm audit --omit=dev` en `api` y `app`).
