# Pruebas del backend

Se usan el runner nativo de Node.js (`node:test`) y Postman/newman, sin dependencias adicionales.

| Tipo | Archivos | Comando | Requiere |
|---|---|---|---|
| Unitarias y de validación | `test/unit/*.test.mjs` | `npm test` | Nada (compila y prueba) |
| Integración de la API | `test/api/*.test.mjs` | `npm run test:api` | Backend corriendo + cuentas de prueba |
| Colección Postman | `../postman/ArreglaloYa.postman_collection.json` | `npx newman run ../postman/ArreglaloYa.postman_collection.json -e ../postman/ArreglaloYa.postman_environment.json` | Backend corriendo |

- Las pruebas de API usan `API_URL` (por defecto `http://localhost:8080/api/v1`).
- El inicio de sesión tiene un límite de 10 intentos por minuto: si se ejecutan las pruebas varias veces seguidas, espera un minuto.
- La carpeta `evidencia/` guarda la salida de la última ejecución.

## Lista de pruebas

### Unitarias y de validación (47)

| Archivo | Qué prueba | Cantidad |
|---|---|---|
| `reglas.test.mjs` | Porcentajes de estadísticas, fechas en hora de Bolivia, formato de documentos y privacidad de la dirección | 11 |
| `validaciones.test.mjs` | Validación de datos de entrada (DTO) | 11 |
| `cancelacion.test.mjs` | Regla de penalización por cancelación (RN-12): estados, límite de 24 h, anticipo, fecha pasada o sin agendar y redondeo | 14 |
| `resumen.test.mjs` | Resumen mensual del cliente: rango del mes en hora de Bolivia, mes actual y futuro, totales, redondeo y gasto no negativo | 11 |

### Integración de la API (39)

| Casos | Grupo |
|---|---|
| CP-01 a CP-06 | Autenticación |
| CP-07 a CP-09 | Autorización por roles |
| CP-10 a CP-12 | Estadísticas del administrador |
| CP-13 a CP-15 | Verificación de trabajadores |
| CP-16 a CP-24 | Proceso completo de un servicio |
| CP-25 a CP-31 | Cancelación de solicitudes |
| CP-32 a CP-39 | Resumen mensual del cliente |

Casos de cancelación:

| Caso | Qué comprueba | Resultado esperado |
|---|---|---|
| CP-25 | Previsualizar una solicitud PENDIENTE | Se puede cancelar, 0% y la solicitud no cambia |
| CP-26 | Motivo OTRO sin detalle | 400 |
| CP-27 | Motivo que no existe | 400 |
| CP-28 | Otro usuario intenta cancelar una solicitud ajena | 403 |
| CP-29 | Cancelación exitosa y consulta del registro guardado | 200 y estado CANCELADO |
| CP-30 | Cancelar dos veces la misma solicitud | 409 |
| CP-31 | Cancelar una solicitud EN_PROCESO | 400 |

Casos del resumen mensual:

| Caso | Qué comprueba | Resultado esperado |
|---|---|---|
| CP-32 | Resumen del cliente del mes actual | 200 con todos los campos |
| CP-33 | Cliente recién registrado | Todo en 0 y `sinActividad` true |
| CP-34 | Un trabajador pide el resumen | 403 |
| CP-35 | Petición sin token | 401 |
| CP-36 | `mes=13` | 400 |
| CP-37 | Mes futuro | 400 |
| CP-38 | Publicar una solicitud | `solicitados` sube en 1 |
| CP-39 | Pagar el anticipo | `totalPagado` sube en ese monto |
