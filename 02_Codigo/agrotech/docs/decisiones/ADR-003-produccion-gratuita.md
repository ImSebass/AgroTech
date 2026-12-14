# ADR-003 · Producción a 0 COP/mes con servicios gratuitos permanentes

| Campo | Valor |
|---|---|
| Estado | **Aceptada** (D-2 del director, 14/12/2026), para el despliegue de la sustentación |
| Sustituye a | [ADR-002](ADR-002-despliegue-aws.md) (AWS, unos 55 USD al mes), que se conserva como alternativa de pago |
| Requisitos | RNF-04 (seguridad), RNF-07 (disponibilidad), RNF-09 (consumo de datos) |

## Contexto
- El presupuesto de operación es de 0 COP al mes. Sin planes de pago ni métodos de pago registrados, y con todas las cuentas a nombre del director.
- La API necesita un proceso persistente con WebSocket y tareas periódicas, PostgreSQL 17 con PostGIS, almacenamiento persistente de fotos, FCM y una URL pública con HTTPS para Wompi Sandbox.
- La investigación con fuentes oficiales está en [INVESTIGACION_ALOJAMIENTO.md](../despliegue/INVESTIGACION_ALOJAMIENTO.md).

## Decisión
- **Componentes:**
  - API y WebSocket en **Render Free** (Virginia);
  - base de datos en **Neon Free** (`aws-us-east-1`, PostGIS, 0,25 CU);
  - fotos en **Neon Object Storage**;
  - push con **Firebase Spark**;
  - APK con **EAS Build Free**;
  - correo con **Resend** por API HTTPS (Render Free bloquea la salida SMTP);
  - CI con **GitHub Actions**.
- **Respaldo gratuito por pieza:** Koyeb, Aiven y un segundo proyecto de Neon.
- El detalle está en [ARQUITECTURA_PRODUCCION.md](../despliegue/ARQUITECTURA_PRODUCCION.md).

## Consecuencias
- **Positivas:**
  - coste cero y sin riesgo de facturación (Neon y Render suspenden, no facturan);
  - despliegue desde `main` sin el ordenador del director;
  - todo se gestiona con CLI o API oficiales, salvo los pasos de cuenta.
- **Negativas:**
  - arranque en frío de unos 60 s;
  - la documentación de Render y la de Koyeb desaconsejan sus planes gratuitos para producción, así que hay que aceptar ese riesgo para un piloto;
  - presupuesto de unas 400 h activas al mes de la base;
  - una sola región (costa este de EE. UU.), con la latencia desde Colombia por medir;
  - copias propias por un flujo de Actions.
- **Revisión:** antes de pasar del piloto a uso general, o si el consumo de Neon supera el 50 % a mitad de mes.
