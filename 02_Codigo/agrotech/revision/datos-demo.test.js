'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepararDatos, borrarDatos } = require('./datos-demo.cjs');

function fixture(t) {
  const base = fs.realpathSync.native(os.tmpdir());
  const tmp = fs.mkdtempSync(path.join(base, 'agrotech-datos-demo-test-'));
  t.after(() => {
    assert.equal(path.dirname(fs.realpathSync.native(tmp)), base);
    fs.rmSync(tmp, { recursive: true });
  });
  const config = { directorio: path.join(tmp, 'datos'), volumen: 'agrotech-fixture' };
  const volumenes = new Map();
  const docker = ([recurso, accion, ...argumentos]) => {
    if (recurso === 'info') return 'demo';
    const volumen = argumentos.at(-1);
    if (accion === 'inspect') return volumenes.get(volumen) ?? null;
    if (accion === 'create') return volumenes.set(volumen, volumen);
    if (accion === 'rm') return volumenes.delete(volumen);
    throw new Error('Operación Docker inesperada');
  };
  return { config, volumenes, docker };
}

test('reutiliza el volumen, los secretos locales y las fotos entre ejecuciones', (t) => {
  const { config, volumenes, docker } = fixture(t);
  const primero = prepararDatos(config, docker);
  fs.writeFileSync(path.join(primero.fotos, 'foto.jpg'), 'fixture');
  const segundo = prepararDatos(config, docker);
  assert.equal(primero.existeVolumen, false);
  assert.equal(segundo.existeVolumen, true);
  assert.ok(segundo.bd === primero.bd && segundo.jwt === primero.jwt);
  assert.deepEqual(segundo.montaje, primero.montaje);
  assert.equal(segundo.fotos, primero.fotos);
  assert.equal(fs.readFileSync(path.join(segundo.fotos, 'foto.jpg'), 'utf8'), 'fixture');
  assert.equal(volumenes.size, 1);
  assert.match(segundo.montaje[1], /type=volume,src=agrotech-fixture,dst=/);
  borrarDatos(config, docker);
  assert.equal(volumenes.size, 0);
  assert.equal(fs.existsSync(config.directorio), false);
});

test('un volumen ajeno o sin claves correspondientes no se sustituye ni se retira', (t) => {
  const { config, volumenes, docker } = fixture(t);
  volumenes.set(config.volumen, 'ajeno');
  assert.throws(() => prepararDatos(config, docker), /homónimo ajeno/);
  assert.throws(() => borrarDatos(config, docker), /homónimo ajeno/);
  assert.equal(volumenes.get(config.volumen), 'ajeno');
  volumenes.set(config.volumen, config.volumen);
  assert.throws(() => prepararDatos(config, docker), /Faltan las claves/);
  assert.equal(volumenes.size, 1);
  assert.equal(fs.existsSync(config.directorio), false);
});

test('si Docker no responde durante el reinicio explícito, se conservan los archivos', (t) => {
  const { config, docker } = fixture(t);
  const { fotos } = prepararDatos(config, docker);
  const archivo = path.join(fotos, 'foto.jpg');
  fs.writeFileSync(archivo, 'fixture');
  assert.throws(() => borrarDatos(config, () => { throw new Error('Docker no responde'); }), /Docker no responde/);
  assert.equal(fs.readFileSync(archivo, 'utf8'), 'fixture');
});

test('el clon exige procedencia, medios y activación sin generar credenciales ni otra base', (t) => {
  const { config, volumenes, docker } = fixture(t);
  const original = prepararDatos(config, docker);
  const clon = {
    directorio: path.join(config.directorio, 'principal'), volumen: 'agrotech-fixture-principal',
    origen: config, requiereActivacion: true,
  };
  let origen = 'volumen-no-autorizado';
  const dockerClon = (args) => args[3]?.includes('agrotech.revision.origen') ? origen : docker(args);
  assert.throws(() => prepararDatos(clon, dockerClon), /no está disponible/);
  assert.equal(volumenes.size, 1);
  volumenes.set(clon.volumen, clon.volumen);
  assert.throws(() => prepararDatos(clon, dockerClon), /clon de revisión autorizado/);
  origen = config.volumen;
  assert.throws(() => prepararDatos(clon, dockerClon), /carpeta persistente/);
  for (const carpeta of ['fotos', 'fotos-asistencia']) fs.mkdirSync(path.join(clon.directorio, carpeta), { recursive: true });
  assert.throws(() => prepararDatos(clon, dockerClon), /no está activado/);
  fs.writeFileSync(path.join(clon.directorio, 'volumen-activo'), clon.volumen);
  const preparado = prepararDatos(clon, dockerClon);
  assert.ok(preparado.bd === original.bd && preparado.jwt === original.jwt);
  assert.deepEqual(fs.readdirSync(clon.directorio).sort(), ['fotos', 'fotos-asistencia', 'volumen-activo']);
  assert.throws(() => borrarDatos(clon, dockerClon), /protege/);
  assert.equal(volumenes.size, 2);
});
