# Atribuciones de las fotos de prueba

Las mismas fotos de referencia de `api/scripts/semilla/` (recortadas a 4:3, 1200×900 y 480×360, sin metadatos EXIF, GPS,
XMP ni IPTC), usadas por las pruebas E2E al publicar productos. Registro completo: `docs/diseno/FOTOGRAFIAS_DEMO.md`.

| Archivos | Autor | Fuente | Licencia |
|---|---|---|---|
| `mora.jpg`, `mora_min.jpg` | Forest y Kim Starr | [«Starr 050817-3893 Rubus glaucus», Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Starr_050817-3893_Rubus_glaucus.jpg) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Recortada y redimensionada. |
| `papa.jpg`, `papa_min.jpg` | Doğan Alpaslan Demir | [Pexels](https://www.pexels.com/photo/fresh-potatoes-harvest-in-izmir-market-40207161/) | [Licencia de Pexels](https://www.pexels.com/license/) |
| `cebolla.jpg`, `cebolla_min.jpg` | Mike Jones | [Pexels](https://www.pexels.com/photo/bundles-of-fresh-scallions-8805169/) | [Licencia de Pexels](https://www.pexels.com/license/) |
| `platano.jpg`, `platano_min.jpg` | adarah Kumar | [Pexels](https://www.pexels.com/photo/pile-of-fresh-green-plantains-for-market-39049842/) | [Licencia de Pexels](https://www.pexels.com/license/) |
| `tomate.jpg`, `tomate_min.jpg` | Elchin Ahmadov | [Pexels](https://www.pexels.com/photo/fresh-red-tomatoes-in-produce-crates-38901736/) | [Licencia de Pexels](https://www.pexels.com/license/) |

Las pruebas que publican un producto sin indicar la foto usan la de la papa (`soporte/api.js`); los productos de café de
algunas pruebas de búsqueda usan esa foto por defecto, porque la del café no se copió a las pruebas.
