# Validación de la candidata

Pruebas de la rama `release/agrotech-estable-m11` y HEAD `8aaf0415acf6f8ff965408adeb500684d8b056ef`. Los registros de `verificaciones/pruebas` conservan resultado y código de salida. Las pruebas ejecutadas con la candidata se limitaron a la máquina local, almacenes desechables e IA simulada o apagada.

| Comprobación | Resultado | Casos aprobados |
| --- | --- | ---: |
| lint-api | Aprobada |  |
| lint-app | Aprobada |  |
| lint-e2e | Aprobada |  |
| jest-app | Aprobada | 325 |
| api-unit | Aprobada | 256 |
| api-integracion | Aprobada | 214 |
| revision | Aprobada | 13 |
| preparar-e2e-web | Aprobada |  |
| playwright | Aprobada | 69 |
| banco | Aprobada | 100 |
| export-android | Aprobada |  |
| export-ios | Aprobada |  |
| metro-expo-go | Aprobada |  |
| persistencia-ia | Aprobada | 24 |
| arranque-sin-ia | Aprobada | 14 |
| npm-ci-offline-api | Aprobada |  |
| npm-ci-offline-app | Aprobada |  |
| npm-ci-offline-e2e | Aprobada |  |

Referencia M11-B: 325 de aplicación, 256 de API unitaria, 214 de integración, 69 Playwright y 100 del banco. Las pruebas y suites de producto se conservaron por objeto Git. El primer Jest, ejecutado en paralelo con E2E, agotó el tiempo de espera en pedidos y terminó con 321 aprobadas y 4 fallos. La repetición secuencial aprobó las 325 pruebas manteniendo código y límites. El primer registro se preservó como jest-app-concurrente.log.

El navegador y Docker usaron binarios preexistentes. Node.js 24.22.0 y npm 11.19.1 fueron las versiones ejecutadas. La prueba offline de instalaciones limpias de los tres módulos usó caché local, `--offline --ignore-scripts`, sin descarga ni scripts de ciclo de vida. Las pruebas finales utilizaron los módulos de esa instalación. La aceptación física original en Android fue comunicada por el propietario. Las exportaciones y Metro verifican paquetes JavaScript y SDK 58 sin un build nativo ni prueba física adicional.
