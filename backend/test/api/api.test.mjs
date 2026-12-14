// Pruebas de integración de la API REST (backend + PostgreSQL reales).
// Ejecutar con el backend levantado:  npm run test:api
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { api, enDias, login, PNG_1X1 } from './helpers.mjs';

let cliente, trabajador, admin;
let idPlomeria, idCentro;

before(async () => {
  [cliente, trabajador, admin] = await Promise.all([
    login('cliente@demo.com'),
    login('trabajador@demo.com'),
    login('admin@demo.com'),
  ]);
  const categorias = (await api('GET', '/categorias')).datos;
  const zonas = (await api('GET', '/zonas')).datos;
  idPlomeria = categorias.find((c) => c.nombre === 'Plomería').idCategoria;
  idCentro = zonas.find((z) => z.nombre === 'Centro').idZona;
});

describe('Autenticación', () => {
  it('CP-01 inicio de sesión válido devuelve un token y el rol', async () => {
    const r = await api('POST', '/auth/login', { body: { correo: 'cliente@demo.com', password: '123456' } });
    assert.ok([200, 201].includes(r.status));
    assert.ok(r.datos.token);
    assert.equal(r.datos.rol, 'CLIENTE');
    assert.equal(r.datos.passwordHash, undefined, 'nunca devuelve la contraseña');
  });

  it('CP-02 contraseña incorrecta: acceso denegado (401)', async () => {
    const r = await api('POST', '/auth/login', { body: { correo: 'cliente@demo.com', password: 'otra-clave' } });
    assert.equal(r.status, 401);
  });

  it('CP-03 ruta protegida sin token: 401', async () => {
    assert.equal((await api('GET', '/auth/me')).status, 401);
  });

  it('CP-04 token alterado: 401', async () => {
    assert.equal((await api('GET', '/auth/me', { token: cliente + 'x' })).status, 401);
  });

  it('CP-05 registro con un correo que ya existe: 400', async () => {
    const r = await api('POST', '/auth/registro-cliente', {
      body: { nombreCompleto: 'Otra María', correo: 'cliente@demo.com', password: '123456' },
    });
    assert.equal(r.status, 400);
  });

  it('CP-06 registro de trabajador sin documentos obligatorios: 400', async () => {
    const r = await api('POST', '/auth/registro-trabajador', {
      body: {
        nombreCompleto: 'Sin Documentos',
        correo: `sindocs${Date.now()}@prueba.com`,
        password: '123456',
        ciNumero: String(Date.now()).slice(-8),
        categoriasIds: [idPlomeria],
        zonasIds: [idCentro],
      },
    });
    assert.equal(r.status, 400);
  });
});

describe('Autorización por roles', () => {
  it('CP-07 un cliente no puede ver las estadísticas del admin: 403', async () => {
    assert.equal((await api('GET', '/estadisticas/admin', { token: cliente })).status, 403);
  });

  it('CP-08 un trabajador no puede publicar solicitudes: 403', async () => {
    const r = await api('POST', '/solicitudes', {
      token: trabajador,
      body: { idCategoria: idPlomeria, idZona: idCentro, descripcion: 'Prueba de permisos', direccionExacta: 'Calle 1' },
    });
    assert.equal(r.status, 403);
  });

  it('CP-09 un cliente no puede aprobar trabajadores: 403', async () => {
    assert.equal((await api('PATCH', '/trabajadores/1/verificar', { token: cliente, body: { aprobar: true } })).status, 403);
  });
});

describe('Estadísticas del administrador', () => {
  it('CP-10 devuelve resumen, categorías, zonas y evolución', async () => {
    const r = await api('GET', '/estadisticas/admin?agrupacion=mes', { token: admin });
    assert.equal(r.status, 200);
    for (const k of ['resumen', 'porCategoria', 'porZona', 'tendencia']) assert.ok(k in r.datos, k);
    const { total, atendidas, canceladas, porcentajeAtendidas } = r.datos.resumen;
    assert.ok(atendidas + canceladas <= total);
    assert.ok(porcentajeAtendidas >= 0 && porcentajeAtendidas <= 100);
  });

  it('CP-11 rango de fechas al revés: 400', async () => {
    const r = await api('GET', '/estadisticas/admin?desde=2026-12-31&hasta=2026-12-01', { token: admin });
    assert.equal(r.status, 400);
  });

  it('CP-12 categoría inexistente: 404', async () => {
    assert.equal((await api('GET', '/estadisticas/admin?idCategoria=99999', { token: admin })).status, 404);
  });
});

describe('Verificación de trabajadores', () => {
  let idPerfilNuevo;

  it('CP-13 registro de trabajador con documentos queda EN REVISIÓN', async () => {
    const correo = `pedro${Date.now()}@prueba.com`;
    const r = await api('POST', '/auth/registro-trabajador', {
      body: {
        nombreCompleto: 'Pedro Prueba',
        correo,
        password: '123456',
        ciNumero: String(Date.now()).slice(-9),
        categoriasIds: [idPlomeria],
        zonasIds: [idCentro],
        urlCi: PNG_1X1,
        urlAntecedentes: PNG_1X1,
      },
    });
    assert.equal(r.status, 201);
    assert.equal(r.datos.estadoCuenta, 'REVISION');
    const todos = (await api('GET', '/panel/trabajadores/todos', { token: admin })).datos;
    const nuevo = todos.find((t) => t.correo === correo);
    assert.ok(nuevo, 'aparece en la lista del administrador');
    assert.deepEqual(nuevo.documentos, { ci: true, antecedentes: true, experiencia: false });
    idPerfilNuevo = nuevo.idPerfil;
  });

  it('CP-14 observar sin motivo: 400', async () => {
    const r = await api('PATCH', `/trabajadores/${idPerfilNuevo}/verificar`, { token: admin, body: { aprobar: false } });
    assert.equal(r.status, 400);
  });

  it('CP-15 el admin puede ver los documentos y aprobar', async () => {
    const docs = await api('GET', `/trabajadores/${idPerfilNuevo}/documentos`, { token: admin });
    assert.equal(docs.status, 200);
    assert.equal(docs.datos.ci, PNG_1X1);
    const r = await api('PATCH', `/trabajadores/${idPerfilNuevo}/verificar`, { token: admin, body: { aprobar: true } });
    assert.equal(r.status, 200);
    assert.equal(r.datos.estadoCuenta, 'ACTIVO');
  });
});

describe('Proceso completo de un servicio', () => {
  let idSolicitud, idCotizacion, idSaldo;
  const total = 200;

  it('CP-16 no se puede publicar una solicitud con fecha pasada: 400', async () => {
    const r = await api('POST', '/solicitudes', {
      token: cliente,
      body: {
        idCategoria: idPlomeria,
        idZona: idCentro,
        descripcion: 'Fuga de agua en la cocina',
        direccionExacta: 'Calle Jordán #210',
        fechaInicioAgendada: enDias(-2),
        fotosUrls: [PNG_1X1],
      },
    });
    assert.equal(r.status, 400);
  });

  it('CP-17 el cliente publica una solicitud', async () => {
    const r = await api('POST', '/solicitudes', {
      token: cliente,
      body: {
        idCategoria: idPlomeria,
        idZona: idCentro,
        descripcion: 'Fuga de agua en la cocina (prueba automática)',
        direccionExacta: 'Calle Jordán #210',
        montoOfrecido: 150,
        fechaInicioAgendada: enDias(3),
        fotosUrls: [PNG_1X1],
      },
    });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    idSolicitud = r.datos.idSolicitud ?? r.datos.solicitud?.idSolicitud;
    assert.ok(idSolicitud);
  });

  it('CP-18 el trabajador no ve la dirección mientras cotiza', async () => {
    const pedidos = (await api('GET', '/panel/pedidos', { token: trabajador })).datos;
    const p = pedidos.find((x) => x.idSolicitud === idSolicitud);
    assert.ok(p, 'aparece en la bandeja de su zona');
    assert.notEqual(p.direccionExacta, 'Calle Jordán #210');
  });

  it('CP-19 cotizar con una fecha pasada: 400', async () => {
    const r = await api('POST', '/cotizaciones', {
      token: trabajador,
      body: {
        idSolicitud,
        requiereVisita: false,
        costoVisita: 0,
        montoTotalPropuesto: total,
        incluyeMateriales: true,
        fechaInicioAgendada: enDias(-1),
        duracionEstimadaMinutos: 120,
      },
    });
    assert.equal(r.status, 400);
  });

  it('CP-20 el trabajador envía una cotización', async () => {
    const r = await api('POST', '/cotizaciones', {
      token: trabajador,
      body: {
        idSolicitud,
        requiereVisita: false,
        costoVisita: 0,
        montoTotalPropuesto: total,
        incluyeMateriales: true,
        fechaInicioAgendada: enDias(3, 9),
        duracionEstimadaMinutos: 120,
      },
    });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    idCotizacion = r.datos.idCotizacion ?? r.datos.cotizacion?.idCotizacion;
    assert.ok(idCotizacion);
  });

  it('CP-21 el cliente acepta y paga el 25% de anticipo (monto incorrecto: 400)', async () => {
    const acepta = await api('PATCH', `/cotizaciones/${idCotizacion}/responder?estado=ACEPTADA`, { token: cliente, body: {} });
    assert.ok([200, 201].includes(acepta.status), JSON.stringify(acepta.datos));
    const mal = await api('POST', '/pagos', {
      token: cliente,
      body: { idSolicitud, tipo: 'ANTICIPO_25', medioPago: 'PASARELA_APP', monto: 10 },
    });
    assert.equal(mal.status, 400);
    const bien = await api('POST', '/pagos', {
      token: cliente,
      body: { idSolicitud, tipo: 'ANTICIPO_25', medioPago: 'PASARELA_APP', monto: total * 0.25 },
    });
    assert.equal(bien.status, 201, JSON.stringify(bien.datos));
  });

  it('CP-22 con el anticipo pagado, el trabajador ve la dirección, inicia y termina', async () => {
    const p = (await api('GET', '/panel/pedidos', { token: trabajador })).datos.find((x) => x.idSolicitud === idSolicitud);
    assert.equal(p.direccionExacta, 'Calle Jordán #210');
    assert.equal((await api('PATCH', `/panel/pedidos/${idSolicitud}/iniciar`, { token: trabajador })).status, 200);
    assert.equal((await api('PATCH', `/panel/pedidos/${idSolicitud}/terminar`, { token: trabajador })).status, 200);
  });

  it('CP-23 doble firma: el cliente paga el saldo y el trabajador confirma: FINALIZADO', async () => {
    const saldo = await api('POST', '/pagos', {
      token: cliente,
      body: { idSolicitud, tipo: 'SALDO_75', medioPago: 'EFECTIVO', monto: total * 0.75 },
    });
    assert.equal(saldo.status, 201, JSON.stringify(saldo.datos));
    idSaldo = saldo.datos.idPago ?? saldo.datos.pago?.idPago;
    const confirma = await api('PATCH', `/pagos/${idSaldo}/confirmar`, { token: trabajador });
    assert.ok([200, 201].includes(confirma.status), JSON.stringify(confirma.datos));
    const p = (await api('GET', '/panel/pedidos', { token: cliente })).datos.find((x) => x.idSolicitud === idSolicitud);
    assert.equal(p.estado, 'FINALIZADO');
  });

  it('CP-24 el cliente califica una sola vez', async () => {
    const r = await api('POST', '/calificaciones', { token: cliente, body: { idSolicitud, puntaje: 5, comentario: 'Muy puntual' } });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const otra = await api('POST', '/calificaciones', { token: cliente, body: { idSolicitud, puntaje: 1 } });
    assert.ok(otra.status >= 400 && otra.status < 500, 'una segunda calificación se rechaza');
  });
});
