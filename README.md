# Arréglalo Ya

Plataforma web para encontrar trabajadores de servicios del hogar (plomería, electricidad, albañilería y electrodomésticos) en Cochabamba.

Proyecto de la materia Sistemas de Información I.

## Tecnologías

| Parte | Tecnología |
|---|---|
| Frontend | Angular 22, TypeScript 6, HTML, CSS, Chart.js 4 |
| Backend | NestJS 10 (Node.js), API REST, Swagger |
| Base de datos | PostgreSQL 16 con TypeORM 0.3 |
| Seguridad | JWT (@nestjs/jwt), bcryptjs, class-validator, Helmet, límite de peticiones |
| Pruebas | node:test (unitarias e integración), Postman/newman |
| Versión de Node.js del equipo | 24 (LTS) |

## Estructura

```
frontend/   Aplicación Angular
backend/    API REST NestJS (+ base_de_datos.sql, datos_prueba_estadisticas.sql, test/)
postman/    Colección de Postman con el recorrido completo de la API
docs/       Demo para GitHub Pages (sin backend)
```

## Cómo correr el proyecto

### Opción A: GitHub Codespaces (sin instalar nada)

En GitHub: **Code → Codespaces → Create codespace on main**. Trae Node.js 24 y PostgreSQL 16 listos, y las variables del backend ya configuradas (no hace falta `.env`).

Terminal 1 (backend):

```
cd backend
npm run start:dev
```

Debe aparecer `Nest application successfully started` y `Backend Arreglalo Ya corriendo en: http://localhost:8080/api/v1`.

Terminal 2 (frontend):

```
cd frontend
npm start
```

Abrir el puerto **4200** (pestaña Puertos). El frontend manda todo lo que empieza con `/api` al backend (puerto 8080) mediante `frontend/proxy.conf.json`.

> Si el Codespace se creó antes de este cambio: **Ctrl+Shift+P → Codespaces: Rebuild Container**.

### Opción B: en la computadora (Windows)

1. Instalar Node.js 24 y PostgreSQL 16.
2. `cd backend`, copiar `.env.example` a `.env` y poner la contraseña de PostgreSQL.
3. `npm install` y `npm run start:dev` en `backend`; `npm install` y `npm start` en `frontend`.
4. Abrir http://localhost:4200

### Cuentas de prueba

Se crean solas la primera vez que arranca el backend (contraseña `123456`):

| Correo | Rol |
|---|---|
| cliente@demo.com | Cliente |
| trabajador@demo.com | Trabajador (plomería: Centro, Cala Cala, Sarco) |
| admin@demo.com | Administrador |

Documentación de la API (Swagger): http://localhost:8080/api/v1/swagger-ui

### Ver la base de datos

En el Codespace: `psql -h db -U postgres arreglaloya` (contraseña `postgres`), luego por ejemplo `select * from usuario;`.

## Avance actual

**Backend (NestJS + TypeORM + PostgreSQL)** — prefijo `/api/v1`, puerto 8080
- 12 entidades, validación de datos, JWT, roles (cliente, trabajador, administrador), Swagger
- Registro e inicio de sesión; el trabajador queda en revisión hasta que el administrador lo apruebe
- Solicitudes, cotizaciones con control de cruce de horarios (RN-10), pagos con anticipo del 25% y doble firma, calificaciones, reclamos con sanción, categorías y zonas, caducidad a los 30 días (RN-08)
- Módulo `panel`: junta en una sola respuesta los datos que cada pantalla necesita y crea las cuentas de prueba
- Verificación de trabajadores: CI y antecedentes obligatorios (imagen o PDF), observación con motivo y reenvío de documentos
- Suspensión temporal de trabajadores con historial; cancelación con motivo y penalización (RN-12); panel de estadísticas
- Mi cuenta: editar nombre, teléfono, contraseña y (trabajador) especialidades y zonas
- Fechas: no se puede agendar ni cotizar en el pasado (hora de Bolivia)

**Frontend (Angular)** — conectado al backend en todas las pantallas
- Cliente: buscar trabajadores, ver perfiles, publicar solicitud con fotos, recibir cotizaciones, aceptar y pagar el anticipo (simulado), firmar conformidad y pago del saldo, calificar, reclamar y cancelar (RN-12)
- Trabajador: pedidos de su zona y especialidad, cotizar, iniciar y terminar trabajos, confirmar el pago recibido, agenda y perfil
- Administrador: revisar documentos y aprobar u observar trabajadores, suspenderlos, administrar categorías y zonas, resolver reclamos y ver estadísticas con gráficos
- Todos: pantalla Mi cuenta; las consultas se reintentan solas si el servidor no responde un momento

**Versión demo:** `docs/index.html` (GitHub Pages) funciona sin backend con datos de prueba (`npm run build -- --configuration demo`).

## Cómo se conectan

| Acción en la pantalla | Endpoint |
|---|---|
| Iniciar sesión / registrarse | POST /api/v1/auth/login, /auth/registro-cliente, /auth/registro-trabajador |
| Categorías y zonas | GET /api/v1/categorias, /zonas (admin: POST y PATCH .../activar, .../desactivar) |
| Trabajadores y perfiles | GET /api/v1/panel/trabajadores (admin: /panel/trabajadores/todos) |
| Pedidos de cada usuario | GET /api/v1/panel/pedidos |
| Publicar solicitud | POST /api/v1/solicitudes |
| Cancelar | PATCH /api/v1/solicitudes/:id/cancelar |
| Cotizar | POST /api/v1/cotizaciones |
| Aceptar / rechazar cotización | PATCH /api/v1/cotizaciones/:id/responder?estado=ACEPTADA o RECHAZADA |
| Pagar anticipo / saldo | POST /api/v1/pagos |
| Trabajador confirma el pago | PATCH /api/v1/pagos/:id/confirmar |
| Iniciar / terminar servicio | PATCH /api/v1/panel/pedidos/:id/iniciar, .../terminar |
| Calificar | POST /api/v1/calificaciones |
| Reclamar / resolver | POST /api/v1/reclamos, PATCH /api/v1/reclamos/:id/resolver |
| Aprobar o rechazar trabajador | PATCH /api/v1/trabajadores/:id/verificar |
| Panel de estadísticas (admin) | GET /api/v1/estadisticas/admin?desde=&hasta=&idCategoria=&idZona=&agrupacion= |
| Ver documentos de un trabajador (admin) | GET /api/v1/trabajadores/:id/documentos |
| Verificación propia / reenviar documentos | GET /api/v1/trabajadores/mi-perfil/verificacion, PATCH .../mi-perfil/documentos |
| Suspender / levantar / historial | POST /api/v1/trabajadores/:id/suspender, PATCH .../levantar-suspension, GET .../suspensiones |
| Previsualizar cancelación | GET /api/v1/solicitudes/:id/cancelacion/previsualizar |
| Resumen mensual del cliente | GET /api/v1/solicitudes/resumen-mensual |
| Mi cuenta | PATCH /api/v1/auth/me, PATCH /api/v1/auth/me/password, PATCH /api/v1/trabajadores/mi-perfil/servicios |

La documentación completa de cada endpoint (parámetros, cuerpo y respuestas) está en Swagger: `http://localhost:8080/api/v1/swagger-ui`.

## Pruebas

```
cd backend
npm test            # 47 pruebas unitarias y de validación
npm run test:api    # 39 pruebas de integración (con el backend corriendo)
npx newman run ../postman/ArreglaloYa.postman_collection.json -e ../postman/ArreglaloYa.postman_environment.json
```

Detalle en `backend/test/README.md`; la salida de la última ejecución está en `backend/test/evidencia/`.

## Equipo

| Integrante | Responsabilidad |
|---|---|
| (nombre) | [1] JavaScript/TypeScript: conexión frontend–API, tokens |
| (nombre) | [2] HTML y CSS |
| (nombre) | [3] Angular |
| (nombre) | [4] NestJS |
| (nombre) | [5] PostgreSQL y TypeORM |
