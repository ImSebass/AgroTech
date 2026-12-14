# Licencias de los recursos visuales de la app (AT-07-001, decisión D1)

Todos los recursos se empaquetan dentro de la app. Ninguno se descarga en tiempo de ejecución, y ninguno genera costos ni
exige atribución visible en pantalla.

| Recurso | Paquete npm | Versión declarada | Licencia | Comprobado en |
|---|---|---|---|---|
| Atkinson Hyperlegible 400 y 700 (Braille Institute of America, 2020) | `@expo-google-fonts/atkinson-hyperlegible` | `^0.4.1` | Fuente: SIL Open Font License 1.1. Envoltorio npm: MIT (Expo) | `LICENSE_FONT` y `LICENSE` del paquete |
| Bricolage Grotesque 700 y 800 (The Bricolage Grotesque Project Authors, 2022) | `@expo-google-fonts/bricolage-grotesque` | `^0.4.2` | Fuente: SIL Open Font License 1.1. Envoltorio npm: MIT (Expo) | `LICENSE_FONT` y `LICENSE` del paquete |
| Iconos Material Design Icons (Pictogrammers) | `@react-native-vector-icons/material-design-icons` | `^14.0.0` | Componente: MIT (Joel Arvidsson, 2015). Glifos: Apache 2.0 según el proyecto Pictogrammers | `LICENSE` del paquete (MIT). La licencia de los glifos no viene en un archivo aparte del paquete: **NO VERIFICADO** localmente, se toma de la documentación pública del proyecto |
| Carga de fuentes | `expo-font` | `^58.0.12` | MIT | `package.json` |

## Obligaciones
- **SIL OFL 1.1:** se puede usar, empaquetar y distribuir con la app, también con fines comerciales. No se venden las fuentes
  por separado, y si se modificaran no podrían conservar el nombre reservado. La licencia viaja con el paquete en
  `node_modules` y en la compilación.
- **MIT y Apache 2.0:** conservar el aviso de copyright y la licencia en la distribución del código. En la compilación de la
  tienda, el aviso puede ir en una pantalla «Acerca de» o en el documento de licencias de terceros (pendiente para la
  actividad de publicación).

## Peso añadido
- Fuentes de texto: 4 archivos `.ttf`, unos 290 KB en total.
- Fuente de iconos: `MaterialDesignIcons.ttf`, 1,3 MB en la compilación web (incluye todos los glifos aunque la app use 34).
  En Android se empaqueta igual. Reducirla exigiría un subconjunto de la fuente, lo que se deja como mejora posible (no
  afecta al funcionamiento).
- `npm audit` de la app: 22 avisos moderados, los mismos que antes de D1 (herramientas de prueba `jest`, `glob` y
  `minimatch`). Las fuentes y los iconos no añaden ninguno.
