# Fotografías de demostración del catálogo (AT-08-002)

Las 7 publicaciones de demostración (`api/scripts/sembrar.js`) usan fotografías reales de **referencia**. No son fotos de
cosechas de productores reales ni de la mercancía que se vende: cada descripción lo dice con el texto «Foto de referencia:
no es la cosecha publicada». El sistema de fotos de los productores reales (cámara o galería → API) no cambia.

## Registro de licencias

| Producto | Archivo | Fuente | URL original | Autor | Licencia | Atribución | Resolución | Tamaño | Observaciones |
|---|---|---|---|---|---|---|---|---|---|
| Café pergamino seco | `cafe.jpg`, `cafe_min.jpg` | Wikimedia Commons | https://commons.wikimedia.org/wiki/File:Colombian_parchment_coffee.jpg | Felipe Quijano | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | «Colombian parchment coffee», Felipe Quijano, CC BY-SA 4.0, vía Wikimedia Commons. Recortada y redimensionada; la adaptación se comparte bajo CC BY-SA 4.0. | 1200×900 y 480×360 (original 3456×5184) | 161,3 KB y 34,1 KB | Variedad exacta: café pergamino seco colombiano. Atribución obligatoria: va en la descripción de la publicación y aquí. |
| Mora de castilla | `mora.jpg`, `mora_min.jpg` | Wikimedia Commons | https://commons.wikimedia.org/wiki/File:Starr_050817-3893_Rubus_glaucus.jpg | Forest y Kim Starr | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) | «Starr 050817-3893 Rubus glaucus», Forest y Kim Starr, CC BY 3.0, vía Wikimedia Commons. Recortada y redimensionada. | 1200×900 y 480×360 (original 2592×1944) | 196,0 KB y 34,6 KB | Especie exacta (*Rubus glaucus*). Se ve la palma de una mano, sin otros rasgos personales. Atribución obligatoria: va en la descripción y aquí. |
| Papa pastusa | `papa.jpg`, `papa_min.jpg` | Pexels | https://www.pexels.com/photo/fresh-potatoes-harvest-in-izmir-market-40207161/ | Doğan Alpaslan Demir | [Licencia de Pexels](https://www.pexels.com/license/) | Foto de Doğan Alpaslan Demir en Pexels (atribución no obligatoria). | 1200×900 y 480×360 (original 2000×1333) | 187,9 KB y 35,9 KB | **Imagen de referencia: no es papa pastusa.** Es papa de piel clara, sin la coloración rosada típica de la pastusa. La descripción lo dice expresamente. |
| Cebolla junca | `cebolla.jpg`, `cebolla_min.jpg` | Pexels | https://www.pexels.com/photo/bundles-of-fresh-scallions-8805169/ | Mike Jones | [Licencia de Pexels](https://www.pexels.com/license/) | Foto de Mike Jones en Pexels (atribución no obligatoria). | 1200×900 y 480×360 (original 2000×1333) | 139,3 KB y 29,5 KB | Imagen de referencia: atados de cebolla de rama (*Allium fistulosum* o similar), como se vende la cebolla junca; la variedad exacta no se puede confirmar por la foto. |
| Plátano hartón | `platano.jpg`, `platano_min.jpg` | Pexels | https://www.pexels.com/photo/pile-of-fresh-green-plantains-for-market-39049842/ | adarah Kumar | [Licencia de Pexels](https://www.pexels.com/license/) | Foto de adarah Kumar en Pexels (atribución no obligatoria). | 1200×900 y 480×360 (original 2000×2667) | 188,0 KB y 33,9 KB | Imagen de referencia: plátano verde de cocinar, de forma compatible con el hartón; el cultivar no se puede confirmar por la foto. |
| Tomate chonto | `tomate.jpg`, `tomate_min.jpg` | Pexels | https://www.pexels.com/photo/fresh-red-tomatoes-in-produce-crates-38901736/ | Elchin Ahmadov | [Licencia de Pexels](https://www.pexels.com/license/) | Foto de Elchin Ahmadov en Pexels (atribución no obligatoria). | 1200×900 y 480×360 (original 2000×2667) | 197,8 KB y 33,2 KB | Imagen de referencia: tomate redondo de mesa en canastillas, como se vende el chonto; el cultivar no se puede confirmar por la foto. |
| Yuca | `yuca.jpg`, `yuca_min.jpg` | Pexels | https://www.pexels.com/photo/cassava-root-crops-in-close-up-photography-7543161/ | Daniel Dan | [Licencia de Pexels](https://www.pexels.com/license/) | Foto de Daniel Dan en Pexels (atribución no obligatoria). | 1200×900 y 480×360 (original 2000×1333) | 183,8 KB y 33,3 KB | Producto correcto (raíz de yuca con la corteza y la pulpa a la vista). |

Los archivos están en `api/scripts/semilla/` (los 14) y, para las pruebas E2E, en `e2e/fixtures/` (mora, papa, cebolla,
plátano y tomate). Cada carpeta tiene su `ATRIBUCIONES.md`.

## Obligaciones de las licencias y cómo se cumplen

- **CC BY-SA 4.0 (café):** atribución con autor, título, fuente y enlace a la licencia; se indica que la imagen se modificó
  (recorte 4:3 y cambio de tamaño); la adaptación se distribuye bajo la misma licencia CC BY-SA 4.0. No se añaden
  restricciones técnicas ni legales.
- **CC BY 3.0 (mora):** atribución con autor, título, fuente y licencia, e indicación de los cambios.
- **Licencia de Pexels:** uso gratuito, también comercial, y modificación permitidos; atribución no obligatoria (se
  incluye por cortesía). No se venden copias sin modificar ni se suben a otros bancos de imágenes; tampoco se sugiere
  que las personas o marcas de la foto respalden AgroTech.
- Dónde aparece la atribución: en la descripción de cada publicación de demostración (visible en la ficha del producto),
  en este documento y en los `ATRIBUCIONES.md`. Si las fotos se usan en otro medio (por ejemplo, capturas para
  documentación o presentaciones), la atribución de las fotos CC debe acompañarlas.
- Ninguna foto tiene marca de agua, logotipo ni texto comercial.

## Procesamiento

- Herramienta: `.orchestration/tasks/AT-08-002/fotos.mjs`, sin dependencias nuevas. Usa el Chromium de Playwright ya
  instalado, con la red del navegador cortada mientras procesa.
- Descarga única (D3), solo por HTTPS desde `upload.wikimedia.org` e `images.pexels.com`, con verificación del SHA-1
  publicado por Commons. Los originales no se guardan; su SHA-256 queda en la evidencia del paquete (`fotos.json`).
- Recorte 4:3 alrededor del motivo, reducción por pasos sin ampliar nunca, y JPEG con la calidad más alta que cabe en el
  objetivo: foto 1200×900 de 200 KB como máximo y miniatura 480×360 de 36 KB como máximo, por debajo de los límites de la
  API (300 KB y 40 KB, RNF-09). La API solo admite JPEG, así que no se usa WebP.
- Metadatos: los originales traían EXIF, XMP e IPTC (Photoshop). Los JPEG nuevos solo contienen la cabecera JFIF y el perfil
  de color ICC: sin EXIF, GPS, XMP ni IPTC. `fotos.mjs verificar` lo comprueba en los 24 archivos.

## Respaldo cuando la foto no carga

`FotoProducto` (`app/src/componentes/TarjetaProducto.js`) pinta siempre debajo el dibujo de la categoría sobre fondo
neutro. Ese respaldo se ve mientras la foto carga (conexión lenta) o si no hay foto. Si la carga falla (archivo inexistente
o dañado, error del servidor, sin conexión), la foto se retira y queda solo el respaldo, nunca la foto de otro producto.
Si la dirección de la foto cambia, se vuelve a intentar. Lo cubren `app/__tests__/fotoProducto.test.js` y
`e2e/ui/fotos.spec.js`.
