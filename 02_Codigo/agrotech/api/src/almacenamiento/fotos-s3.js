'use strict';

const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

/**
 * Almacenamiento de fotos en Amazon S3 o en un servicio compatible (AGRO-16; AT-11-001: Cloudflare R2 y similares).
 * Misma interfaz que el driver local: guardar(clave, buffer, tipo) · eliminar(clave) · urlPublica(clave, base).
 *
 * - Credenciales: las toma el SDK de AWS_ACCESS_KEY_ID y AWS_SECRET_ACCESS_KEY, o del rol de la instancia en EC2
 *   (IMDSv2); nunca van en el código ni en el repositorio.
 * - La app descarga las fotos directo del bucket por HTTPS (la API no las sirve). Prefijos públicos: productos/ (fotos y
 *   miniaturas de las publicaciones) y perfiles/ (foto de perfil, CU-09).
 * - Claves únicas por publicación o por cambio de foto → caché larga e inmutable en el teléfono (RNF-09).
 * - Con `endpoint` (servicio compatible) no se envía x-amz-server-side-encryption: R2 no lo admite y cifra en reposo por
 *   su cuenta. Su URL pública no se puede deducir del bucket: `urlBase` es obligatoria.
 *
 * @param {{ bucket: string, region: string, urlBase?: string, endpoint?: string, cliente?: { send: Function } }} opciones
 *   `cliente` permite inyectar un doble en las pruebas.
 */
const CLAVE_VALIDA = /^(productos|perfiles)\/[\w-]+\/[\w-]+\.jpg$/;

/**
 * Opciones del cliente S3. AT-15-001: con un servicio compatible se usan rutas (`/<bucket>/<clave>`), no subdominios:
 * Neon Object Storage no admite el estilo virtual y respondería NoSuchBucket (https://neon.com/docs/storage/troubleshooting).
 * Las sumas de verificación solo se envían cuando la operación las exige, como recomienda Neon para los compatibles.
 */
function opcionesCliente({ region, endpoint }) {
  return {
    region,
    maxAttempts: 3,
    ...(endpoint ? { endpoint, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' } : {}),
  };
}

function createAlmacenFotosS3({ bucket, region, urlBase, endpoint, cliente }) {
  if (!bucket) throw new Error('FOTOS_S3_BUCKET es obligatorio con FOTOS_DRIVER=s3.');
  if (endpoint && !urlBase) throw new Error('Con FOTOS_S3_ENDPOINT es obligatoria FOTOS_URL_BASE (URL pública del bucket).');
  const s3 = cliente || new S3Client(opcionesCliente({ region, endpoint }));
  const base = (urlBase || `https://${bucket}.s3.${region}.amazonaws.com`).replace(/\/$/, '');
  const cifrado = endpoint ? {} : { ServerSideEncryption: 'AES256' };

  const validar = (clave) => {
    if (typeof clave !== 'string' || !CLAVE_VALIDA.test(clave)) {
      throw new Error('Clave de foto inválida.');
    }
    return clave;
  };

  return {
    tipo: 's3',
    bucket,
    async guardar(clave, buffer, tipo = 'image/jpeg') {
      await s3.send(new PutObjectCommand({
        Bucket: bucket,
        Key: validar(clave),
        Body: buffer,
        ContentType: tipo,
        CacheControl: 'public, max-age=2592000, immutable',
        ...cifrado,
      }));
    },
    async eliminar(clave) {
      // Borrar una clave que no existe no es error en S3 (igual que el driver local con force).
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: validar(clave) }));
    },
    // Con S3 la URL no depende del host de la petición: siempre la del bucket (o la de FOTOS_URL_BASE).
    urlPublica(clave) {
      return `${base}/${clave}`;
    },
  };
}

module.exports = { createAlmacenFotosS3, opcionesCliente };
