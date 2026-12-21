'use strict';

const sinTildes = (nombre) => nombre.normalize('NFD').toLocaleLowerCase('es-CO')
  .replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ');

// Se evalúan primero las variedades o presentaciones que cambian la categoría o la fotografía.
const familias = [
  [/^tomates? de arbol\b/, 'FRUTAS', 'kg', 'Fruta de sabor ácido y afrutado, ideal para preparar jugos, salsas y dulces caseros.', 'Colombian tree tomatoes (tamarillos), smooth oval fruits with pointed ends and distinctive dark seed pulp.'],
  [/^tomates? chontos?\b/, 'HORTALIZAS', 'kg', 'Tomate de pulpa jugosa, ideal para ensaladas, guisos y salsas de la cocina colombiana.', 'Colombian Chonto tomatoes: slightly elongated oval fruit with natural ripe red tones and authentic skin, in a harvest crate.', 'tomate'],
  [/^tomates? cherry\b/, 'HORTALIZAS', 'kg', 'Tomates pequeños y jugosos, adecuados para ensaladas, pasabocas y preparaciones al horno.', 'Small round cherry tomatoes with a few stems, presented in a shallow produce basket.'],
  [/^tomates?\b/, 'HORTALIZAS', 'kg', 'De pulpa jugosa, se puede usar en ensaladas, guisos y salsas de la cocina colombiana.', 'Ripe tomatoes with natural skin, grouped in a produce tray.', 'tomate'],
  [/^papas? criollas?\b/, 'TUBERCULOS', 'kg', 'Papa de pulpa amarilla, ideal para acompañamientos, sopas y ajiacos de la cocina colombiana.', 'Small golden Colombian criolla potatoes with naturally irregular rounded shapes and a little dry soil.'],
  [/^papas? pastusas?\b/, 'TUBERCULOS', 'kg', 'Papa de textura harinosa al cocinar, ideal para preparar purés, sopas y guisos caseros.', 'Colombian Pastusa potatoes with varied irregular shapes, natural skin and a light dusting of dry soil.', 'papa'],
  [/^papas? capiras?\b/, 'TUBERCULOS', 'kg', 'Papa versátil para cocinar, freír o añadir a sopas y guisos de la cocina colombiana.', 'Colombian Capira (Diacol Capiro) potatoes, natural pink-red skin and shallow eyes, lightly dusted with soil.'],
  [/^papas?\b/, 'TUBERCULOS', 'kg', 'Tubérculo versátil para sopas, guisos y acompañamientos en la cocina de todos los días.', 'Natural potatoes with a light dusting of dry soil.', 'papa'],
  [/^aguacates? hass\b/, 'FRUTAS', 'kg', 'Aguacate de pulpa cremosa, apropiado para ensaladas, tostadas y preparaciones como guacamole.', 'Pebbly dark green Hass avocados, one neatly cut open to show the pale green flesh and pit.'],
  [/^aguacates? papelillos?\b/, 'FRUTAS', 'kg', 'Aguacate de cáscara fina y pulpa suave, ideal para ensaladas y acompañamientos caseros.', 'Elongated Colombian Papelillo avocados with thin, smooth green skin; one neatly opened on a clean board.'],
  [/^aguacates?\b/, 'FRUTAS', 'kg', 'De pulpa suave, es una opción para preparar ensaladas, salsas y acompañamientos caseros.', 'Fresh avocados presented whole with one cut half.'],
  [/^cebollas? juncas?\b/, 'HORTALIZAS', 'kg', 'Cebolla larga de sabor aromático, ideal para preparar hogao, caldos y guisos tradicionales.', 'Colombian bunching onions with long green leaves and slender white stems in a loose bunch.', 'cebolla'],
  [/^cebollas? cabezonas?\b/, 'HORTALIZAS', 'kg', 'Cebolla de bulbo que aporta sabor a guisos, sopas, ensaladas y otras preparaciones caseras.', 'Round bulb onions with thin papery skin and natural root ends.'],
  [/^platanos?(?: harton(?:es)?)?$/, 'PLATANO', 'unidad', 'Plátano para cocinar, apto para patacones y otras preparaciones según su estado de maduración.', 'Colombian cooking plantains, large and angular, grouped naturally with authentic peel.', 'platano'],
  [/^bananos?\b/, 'PLATANO', 'unidad', 'Fruta de pulpa suave que se puede comer sola o usar en batidos, postres y desayunos.', 'A natural hand of ripe Colombian dessert bananas, with subtle peel speckles.'],
  [/^yucas?\b/, 'TUBERCULOS', 'kg', 'Raíz de pulpa firme que se puede cocinar para acompañar platos, preparar sopas o freír.', 'Cassava roots with coarse brown bark and a single pale cut end.', 'yuca'],
  [/^arracachas?\b/, 'TUBERCULOS', 'kg', 'Raíz aromática de textura suave al cocinar, ideal para cremas, sopas y acompañamientos.', 'Colombian arracacha, tapered irregular Andean roots, showing their natural skin on a harvest mat.'],
  [/^zanahorias?\b/, 'HORTALIZAS', 'kg', 'Hortaliza versátil para ensaladas, sopas, jugos o acompañamientos en la cocina diaria.', 'Naturally shaped carrots with subtle soil marks and a few leafy tops.'],
  [/^moras?\b/, 'FRUTAS', 'kg', 'Fruta de sabor agridulce, adecuada para preparar jugos, postres y mermeladas caseras.', 'Andean blackberry clusters with dark purple drupelets and authentic berry texture.', 'mora'],
  [/^fresas?\b/, 'FRUTAS', 'kg', 'Fruta de pulpa jugosa, ideal para consumir sola o preparar batidos, postres y ensaladas.', 'Ripe strawberries with authentic seeds and green calyxes in a shallow punnet.'],
  [/^maracuyas?\b/, 'FRUTAS', 'kg', 'Fruta de pulpa aromática y ácida, ideal para preparar jugos, salsas y postres caseros.', 'Passion fruit as named, with a cut half showing its aromatic yellow seed pulp.'],
  [/^lulos?\b/, 'FRUTAS', 'kg', 'Fruta de sabor ácido y aromático, tradicional en jugos, batidos y bebidas colombianas.', 'Colombian lulo fruit with orange skin, round shape and green seed pulp visible in one cut fruit.'],
  [/^guayabas?\b/, 'FRUTAS', 'kg', 'Fruta aromática que se puede consumir sola o usar en jugos, dulces y preparaciones caseras.', 'Fresh Colombian guavas, one cut open, showing the flesh color appropriate to the named variety.'],
  [/^frijoles?\b|^frijol\b/, 'GRANOS', 'kg', 'Grano apto para sopas, guisos y platos caseros. Antes de cocinarlo, se puede remojar.', 'Clean whole beans of the named type and color, displayed in a shallow scoop; match the named processing state.'],
  [/^arvejas?\b/, 'GRANOS', 'kg', 'Grano versátil para sopas, guisos y arroces, adecuado también para preparar acompañamientos.', 'Peas in the exact presentation named. Show pods for fresh peas and loose dry peas only when specified.'],
  [/^maiz(?: amarillo)?$/, 'GRANOS', 'kg', 'Grano para preparar arepas, sopas y otras recetas, según la presentación que se elija.', 'Yellow Colombian maize kernels with enough variation in color and size to appear natural.'],
  [/^cafes? pergamino\b/, 'CAFE_CACAO', 'kg', 'Café seco que conserva la capa de pergamino y está destinado a la trilla antes de la tostión.', 'Dry parchment coffee (café pergamino seco): pale beige papery husks still encase the beans, shown in a shallow wooden sample tray. No roasted brown beans.'],
  [/^cafes? tostados? en grano\b/, 'CAFE_CACAO', 'kg', 'Café tostado en grano para moler antes de preparar la bebida, según el método preferido.', 'Whole roasted brown coffee beans with center creases, a natural roast color and no packaging.'],
  [/^cacaos? en grano\b/, 'CAFE_CACAO', 'kg', 'Cacao en grano para preparar chocolate y otras elaboraciones, según el proceso elegido.', 'Whole dry cacao beans with their natural reddish brown shells, textured and oblong, displayed in a shallow sample tray.'],
  [/^leche de vaca$/, 'LACTEOS_HUEVOS', 'litro', 'Leche de vaca para bebidas y recetas caseras. Consulte al productor por su presentación.', 'A clean transparent food-grade carafe of cow milk on a clean kitchen surface with soft window light.'],
  [/^huevos?(?: campesinos?| de gallina)?$/, 'LACTEOS_HUEVOS', 'docena', 'Huevos para desayunos, comidas y recetas de panadería, adecuados para diversas preparaciones caseras.', 'Chicken eggs with authentic matte shells arranged safely in a pulp tray or harvest basket.'],
  [/^quesos?(?: campesinos?)?$/, 'LACTEOS_HUEVOS', 'kg', 'Queso de textura suave, adecuado para acompañar arepas, desayunos y preparaciones caseras.', 'Colombian fresh queso campesino, a simple cut block with a gently textured white interior on a clean food board.'],
  [/^miel(?: de abejas?)?$/, 'OTROS', 'kg', 'Miel de abejas para acompañar bebidas, frutas y preparaciones de panadería o repostería.', 'Natural amber honey in a clean unbranded glass jar, with a small honey dipper on a clean surface.'],
];

const buscar = (nombre) => familias.find(([patron]) => patron.test(sinTildes(nombre)));

function reglaLocal(nombre) {
  const familia = buscar(nombre);
  if (familia) {
    const [, categoria, unidad, descripcion, , foto] = familia;
    return { estado: 'reconocido', categoria, unidad, descripcion, foto };
  }
  const normalizado = sinTildes(nombre);
  const sinFicha = { categoria: null, unidad: null, descripcion: null };
  if (/^(surtido|producto|varios|canasta|mercado|carga|cosas|venta)$/.test(normalizado)) return { estado: 'ambiguo', ...sinFicha };
  if (/^(telefono|celular|computador|pintura|televisor|tornillos?)$/.test(normalizado)) return { estado: 'no_agricola', ...sinFicha };
  return { estado: 'sin_sugerencia', ...sinFicha };
}

function promptImagen({ nombre, variante, alternativa = 0 }) {
  const presentacion = buscar(nombre)?.[4] || 'Show the named Colombian product, with the variety and processing state as named, presented in an appropriate clean setting.';
  const composiciones = [
    'Slightly elevated three-quarter view, with a small group arranged together and a softly blurred natural setting.',
    'Close overhead three-quarter view, with an asymmetric arrangement on a clean surface and soft side lighting.',
    'Eye-level detail of the produce on a clean surface, with an understated background and a few pieces placed in the foreground.',
    'Soft backlighting, with a compact central group and a subtly blurred background appropriate to the product.',
  ];
  return [
    `Photorealistic commercial agricultural catalog photography of the Colombian product named ${JSON.stringify(nombre)}.`,
    'Respect the named variety and its processing state.',
    presentacion,
    composiciones[variante ? 1 + (alternativa % (composiciones.length - 1)) : 0],
    'Natural daylight and shadows, true-to-life colors and proportions, authentic textures, and subtle natural imperfections where appropriate.',
    'Keep the main subject centered within a generous safe margin for landscape covers and thumbnails, with moderate depth of field.',
    'Generic representative product, without people, text, watermarks, logos, graphics, illustration, CGI, glossy plastic or oversaturated colors.',
  ].join(' ');
}

module.exports = { reglaLocal, promptImagen };
