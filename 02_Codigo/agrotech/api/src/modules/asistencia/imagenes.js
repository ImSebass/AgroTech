'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const { createAlmacenFotosLocal } = require('../../almacenamiento/fotos-local');
const { validarFotos } = require('../productos/productos.validacion');
const { ErrorProveedor } = require('./proveedores');

// Se usa el decodificador que ya viene con las herramientas locales de Expo.
const desdeExpo = createRequire(path.resolve(__dirname, '../../../../app/package.json'));

function dimensiones(bytes) {
  const firmaPng = '89504e470d0a1a0a';
  if (bytes.length < 24 || bytes.length > 6 * 1024 * 1024) return [];
  if (bytes.subarray(0, 8).toString('hex') === firmaPng && bytes.toString('ascii', 12, 16) === 'IHDR') {
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  }
  if (bytes.readUInt16BE(0) !== 0xffd8) return [];
  let pos = 2;
  while (pos + 9 < bytes.length && bytes[pos] === 0xff) {
    if (bytes[pos + 1] === 0xff) { pos += 1; continue; }
    const marca = bytes[pos + 1];
    if (marca === 0xda || marca === 0xd9) break;
    const largo = bytes.readUInt16BE(pos + 2);
    if (largo < 2 || pos + 2 + largo > bytes.length) break;
    if ([0xc0, 0xc1, 0xc2].includes(marca) && largo >= 8) {
      return [bytes.readUInt16BE(pos + 7), bytes.readUInt16BE(pos + 5)];
    }
    pos += 2 + largo;
  }
  return [];
}

async function normalizar(bytes, limites, recorte = 0) {
  if (!Buffer.isBuffer(bytes)) throw new ErrorProveedor('invalida');
  const [ancho, alto] = dimensiones(bytes);
  if (!ancho || !alto || ancho > 2048 || alto > 2048 || ancho * alto > 4_000_000) throw new ErrorProveedor('invalida');
  try {
    const Jimp = desdeExpo('jimp-compact');
    const imagen = await Jimp.read(bytes);
    if (recorte) {
      const x = Math.floor(ancho * recorte);
      const y = Math.floor(alto * recorte);
      imagen.crop(x, y, ancho - 2 * x, alto - 2 * y);
    }
    const jpeg = (max, calidad) => {
      const copia = imagen.clone();
      if (Math.max(copia.bitmap.width, copia.bitmap.height) > max) copia.scaleToFit(max, max);
      return copia.quality(calidad).getBufferAsync(Jimp.MIME_JPEG);
    };
    const foto = { buffer: await jpeg(1024, 60) };
    const miniatura = { buffer: await jpeg(320, 50) };
    validarFotos({ foto, miniatura }, limites);
    return { foto, miniatura };
  } catch {
    throw new ErrorProveedor('invalida');
  }
}

function almacenPrivado(dirPublico) {
  const dir = `${dirPublico}-asistencia`;
  const almacen = createAlmacenFotosLocal({ dir });
  const claves = (id) => [`${id}.jpg`, `${id}_min.jpg`];
  return {
    async guardar(id, fotos) {
      const [foto, miniatura] = claves(id);
      await almacen.guardar(foto, fotos.foto.buffer);
      await almacen.guardar(miniatura, fotos.miniatura.buffer);
    },
    async leer(id, soloFoto = false) {
      const [foto, miniatura] = claves(id);
      const leerFoto = (clave) => fs.readFile(path.join(dir, clave)).then((buffer) => ({ buffer }));
      const [normal, mini] = await Promise.all([leerFoto(foto), soloFoto ? null : leerFoto(miniatura)]);
      return { foto: normal, miniatura: mini };
    },
    async eliminar(id) { return Promise.all(claves(id).map((clave) => almacen.eliminar(clave))); },
  };
}

// Solo el servicio del servidor asigna esta clave al publicar la portada ya aprobada.
function origenFoto(clave) {
  if (clave?.startsWith('productos-ia/')) return 'IA';
  if (clave?.startsWith('productos-ia-demo/')) return 'IA_SIMULADA';
  return undefined;
}

module.exports = { normalizar, almacenPrivado, origenFoto };
