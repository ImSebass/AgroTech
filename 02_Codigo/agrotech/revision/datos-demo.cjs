'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ETIQUETA = 'agrotech.revision.datos';
const ETIQUETA_ORIGEN = 'agrotech.revision.origen';
const DESTINO_PG = '/var/lib/postgresql/data';

function esDirectorioPropio(directorio) {
  const estado = fs.lstatSync(directorio);
  return estado.isDirectory() && !estado.isSymbolicLink() &&
    path.dirname(fs.realpathSync.native(directorio)) === fs.realpathSync.native(path.dirname(directorio));
}

function credenciales({ directorio, volumen }) {
  if (!esDirectorioPropio(directorio)) throw new Error('La carpeta de datos no es un directorio local de la demostración.');
  const archivo = path.join(directorio, 'credenciales.json');
  if (fs.lstatSync(archivo).isSymbolicLink() || !fs.lstatSync(archivo).isFile()) throw new Error('Archivo de claves local inválido.');
  const datos = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  if (datos.volumen !== volumen || !/^[a-f0-9]{36}$/.test(datos.bd) || !/^[a-f0-9]{64}$/.test(datos.jwt)) {
    throw new Error('Las claves locales de la demostración no corresponden al volumen.');
  }
  return { bd: datos.bd, jwt: datos.jwt };
}

function estadoVolumen({ volumen }, docker) {
  const etiqueta = docker(['volume', 'inspect', '--format', '{{index .Labels "' + ETIQUETA + '"}}', volumen], { permitirFallo: true });
  if (etiqueta !== null && etiqueta !== volumen) throw new Error('Existe un volumen homónimo ajeno a AgroTech. Se dejó intacto.');
  return etiqueta !== null;
}

function prepararDatos(config, docker) {
  const { directorio, volumen, origen } = config;
  const existeVolumen = estadoVolumen(config, docker);
  const montaje = ['--mount', 'type=volume,src=' + volumen + ',dst=' + DESTINO_PG + ',volume-nocopy'];
  if (origen) {
    if (!existeVolumen) throw new Error('El volumen persistente preparado no está disponible en este equipo. En un equipo nuevo use --datos-temporales (docs/desarrollo/ENTORNO_LOCAL.md).');
    const procedencia = docker(['volume', 'inspect', '--format', '{{index .Labels "' + ETIQUETA_ORIGEN + '"}}', volumen]);
    if (procedencia !== origen.volumen) throw new Error('El volumen no corresponde al clon de revisión autorizado.');
    const fotos = path.join(directorio, 'fotos');
    for (const carpeta of [directorio, fotos, fotos + '-asistencia']) {
      if (!fs.existsSync(carpeta) || !esDirectorioPropio(carpeta)) {
        throw new Error('Falta una carpeta persistente de medios válida. Recupere el almacenamiento antes de iniciar.');
      }
    }
    if (config.requiereActivacion) {
      const activacion = path.join(directorio, 'volumen-activo');
      if (!fs.existsSync(activacion) || !fs.lstatSync(activacion).isFile()
          || fs.readFileSync(activacion, 'utf8').trim() !== volumen) {
        throw new Error('El almacenamiento principal todavía no está activado en este equipo. Use --datos-temporales (docs/desarrollo/ENTORNO_LOCAL.md).');
      }
    }
    // El clon físico conserva PostgreSQL y reutiliza en ejecución la firma local de B.
    return { ...credenciales(origen), fotos, existeVolumen, montaje };
  }
  const archivo = path.join(directorio, 'credenciales.json');
  if (!fs.existsSync(archivo)) {
    if (existeVolumen) throw new Error('Faltan las claves del volumen de demostración. Recupere la carpeta de datos antes de arrancar.');
    fs.mkdirSync(directorio, { recursive: true, mode: 0o700 });
    if (!esDirectorioPropio(directorio)) throw new Error('Carpeta de datos redirigida.');
    fs.writeFileSync(archivo, JSON.stringify({
      volumen, bd: crypto.randomBytes(18).toString('hex'), jwt: crypto.randomBytes(32).toString('hex'),
    }) + '\n', { flag: 'wx', mode: 0o600 });
  }

  const secretos = credenciales(config);
  const fotos = path.join(directorio, 'fotos');
  fs.mkdirSync(fotos, { recursive: true, mode: 0o700 });
  if (!esDirectorioPropio(fotos)) throw new Error('Carpeta de fotos redirigida.');
  if (!existeVolumen) docker(['volume', 'create', '--label', ETIQUETA + '=' + volumen, volumen]);
  if (!estadoVolumen(config, docker)) throw new Error('No se pudo verificar la propiedad del volumen de demostración.');
  return { ...secretos, fotos, existeVolumen, montaje };
}

function borrarDatos(config, docker) {
  if (config.origen) throw new Error('El lanzador protege los volúmenes y archivos recuperados.');
  docker(['info', '--format', '{{.ServerVersion}}']);
  const existeVolumen = estadoVolumen(config, docker);
  const { directorio, volumen } = config;
  if (fs.existsSync(directorio)) credenciales(config);
  if (existeVolumen) {
    docker(['volume', 'rm', volumen]);
    if (estadoVolumen(config, docker)) throw new Error('El volumen sigue presente. La carpeta de fotos se conservó.');
  }
  if (fs.existsSync(directorio)) {
    if (!esDirectorioPropio(directorio)) throw new Error('Carpeta de datos redirigida.');
    fs.rmSync(directorio, { recursive: true });
  }
}

module.exports = { prepararDatos, borrarDatos };
