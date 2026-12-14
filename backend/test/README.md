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
