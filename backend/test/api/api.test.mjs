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

describe('Cancelación de solicitudes', () => {
  let idSolicitud;

  // Publica una solicitud de prueba del cliente y devuelve su id
  async function publicar(descripcion) {
    const r = await api('POST', '/solicitudes', {
      token: cliente,
      body: {
        idCategoria: idPlomeria,
        idZona: idCentro,
        descripcion,
        direccionExacta: 'Calle Jordán #210',
        montoOfrecido: 200,
        fechaInicioAgendada: enDias(5),
        fotosUrls: [PNG_1X1],
      },
    });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    return r.datos.idSolicitud;
  }

  const cancelar = (id, token, body) => api('PATCH', `/solicitudes/${id}/cancelar`, { token, body });

  async function estadoDe(id) {
    return (await api('GET', `/solicitudes/${id}`, { token: cliente })).datos.estado;
  }

  before(async () => {
    idSolicitud = await publicar('Grifo que gotea (prueba automática de cancelación)');
  });

  it('CP-25 previsualizar una solicitud PENDIENTE: se puede, 0% y no la modifica', async () => {
    const r = await api('GET', `/solicitudes/${idSolicitud}/cancelacion/previsualizar`, { token: cliente });
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.estadoActual, 'PENDIENTE');
    assert.equal(r.datos.puedeCancelar, true);
    assert.equal(r.datos.porcentajePenalizacion, 0);
    assert.equal(await estadoDe(idSolicitud), 'PENDIENTE');
  });

  it('CP-26 motivo OTRO sin detalle: 400', async () => {
    const r = await cancelar(idSolicitud, cliente, { motivo: 'OTRO' });
    assert.equal(r.status, 400);
    assert.match(String(r.datos.message), /mínimo 10 caracteres/);
  });

  it('CP-27 motivo que no existe: 400', async () => {
    const r = await cancelar(idSolicitud, cliente, { motivo: 'NO_EXISTE' });
    assert.equal(r.status, 400);
    assert.match(String(r.datos.message), /El motivo debe ser uno de/);
  });

  it('CP-28 otro usuario no puede cancelar una solicitud ajena: 403', async () => {
    const r = await cancelar(idSolicitud, trabajador, { motivo: 'CAMBIO_DE_PLANES' });
    assert.equal(r.status, 403);
    assert.equal(await estadoDe(idSolicitud), 'PENDIENTE', 'la solicitud no cambió');
  });

  it('CP-29 cancelación exitosa: queda CANCELADO y el registro se puede consultar', async () => {
    const detalle = 'Ya no estaré en casa esa semana';
    const r = await cancelar(idSolicitud, cliente, { motivo: 'OTRO', detalle });
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.equal(await estadoDe(idSolicitud), 'CANCELADO');

    const registro = await api('GET', `/solicitudes/${idSolicitud}/cancelacion`, { token: cliente });
    assert.equal(registro.status, 200);
    assert.equal(registro.datos.idSolicitud, idSolicitud);
    assert.equal(registro.datos.motivo, 'OTRO');
    assert.equal(registro.datos.detalle, detalle);
    assert.equal(registro.datos.estadoAlCancelar, 'PENDIENTE');
    assert.equal(registro.datos.porcentajePenalizacion, 0);
    assert.equal(registro.datos.montoReembolso, 0);
  });

  it('CP-30 cancelar dos veces la misma solicitud: 409', async () => {
    const r = await cancelar(idSolicitud, cliente, { motivo: 'CAMBIO_DE_PLANES' });
    assert.equal(r.status, 409);
  });

  it('CP-31 una solicitud EN_PROCESO no se puede cancelar: 400', async () => {
    const total = 200;
    const id = await publicar('Cambio de tubería (prueba automática de cancelación)');
    const cotizacion = await api('POST', '/cotizaciones', {
      token: trabajador,
      body: {
        idSolicitud: id,
        requiereVisita: false,
        costoVisita: 0,
        montoTotalPropuesto: total,
        incluyeMateriales: true,
        fechaInicioAgendada: enDias(5),
        duracionEstimadaMinutos: 60,
      },
    });
    assert.equal(cotizacion.status, 201, JSON.stringify(cotizacion.datos));
    const idCotizacion = cotizacion.datos.idCotizacion ?? cotizacion.datos.cotizacion?.idCotizacion;
    const acepta = await api('PATCH', `/cotizaciones/${idCotizacion}/responder?estado=ACEPTADA`, { token: cliente, body: {} });
    assert.equal(acepta.status, 200, JSON.stringify(acepta.datos));
    const anticipo = await api('POST', '/pagos', {
      token: cliente,
      body: { idSolicitud: id, tipo: 'ANTICIPO_25', medioPago: 'PASARELA_APP', monto: total * 0.25 },
    });
    assert.equal(anticipo.status, 201, JSON.stringify(anticipo.datos));
    assert.equal((await api('PATCH', `/panel/pedidos/${id}/iniciar`, { token: trabajador })).status, 200);

    const r = await cancelar(id, cliente, { motivo: 'CAMBIO_DE_PLANES' });
    const estado = await estadoDe(id);

    // Se termina el servicio para liberar la agenda del trabajador y poder repetir las pruebas
    await api('PATCH', `/panel/pedidos/${id}/terminar`, { token: trabajador });
    const saldo = await api('POST', '/pagos', {
      token: cliente,
      body: { idSolicitud: id, tipo: 'SALDO_75', medioPago: 'EFECTIVO', monto: total * 0.75 },
    });
    const idSaldo = saldo.datos.idPago ?? saldo.datos.pago?.idPago;
    await api('PATCH', `/pagos/${idSaldo}/confirmar`, { token: trabajador });

    assert.equal(r.status, 400);
    assert.match(String(r.datos.message), /ya inició el servicio/);
    assert.equal(estado, 'EN_PROCESO', 'la solicitud no cambió');
    assert.equal(await estadoDe(id), 'FINALIZADO');
  });
});

describe('Resumen mensual del cliente', () => {
  const RUTA = '/solicitudes/resumen-mensual';
  const resumen = (token, query = '') => api('GET', RUTA + query, { token });
  let idSolicitud;

  it('CP-32 el cliente obtiene su resumen del mes actual con todos los campos', async () => {
    const r = await resumen(cliente);
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    for (const campo of ['anio', 'mes', 'nombreMes', 'desde', 'hasta', 'solicitados', 'completados', 'cancelados', 'totalPagado', 'totalReembolsado', 'totalGastado', 'sinActividad']) {
      assert.ok(campo in r.datos, campo);
    }
    const bolivia = new Date(Date.now() - 4 * 3600 * 1000); // hora de Bolivia
    assert.equal(r.datos.anio, bolivia.getUTCFullYear());
    assert.equal(r.datos.mes, bolivia.getUTCMonth() + 1);
    assert.ok(r.datos.totalGastado >= 0);
  });

  it('CP-33 un cliente nuevo no tiene actividad: todo en 0 y sinActividad true', async () => {
    const registro = await api('POST', '/auth/registro-cliente', {
      body: { nombreCompleto: 'Cliente Nuevo', correo: `nuevo${Date.now()}@prueba.com`, password: '123456' },
    });
    assert.equal(registro.status, 201, JSON.stringify(registro.datos));
    const r = await resumen(registro.datos.token);
    assert.equal(r.status, 200);
    for (const campo of ['solicitados', 'completados', 'cancelados', 'totalPagado', 'totalReembolsado', 'totalGastado']) {
      assert.equal(r.datos[campo], 0, campo);
    }
    assert.equal(r.datos.sinActividad, true);
  });

  it('CP-34 un trabajador no tiene resumen de cliente: 403', async () => {
    assert.equal((await resumen(trabajador)).status, 403);
  });

  it('CP-35 sin token: 401', async () => {
    assert.equal((await resumen()).status, 401);
  });

  it('CP-36 mes fuera de rango (13): 400', async () => {
    const r = await resumen(cliente, '?mes=13');
    assert.equal(r.status, 400);
    assert.match(String(r.datos.message), /entre 1 y 12/);
  });

  it('CP-37 mes futuro: 400', async () => {
    const proximoAnio = new Date(Date.now() - 4 * 3600 * 1000).getUTCFullYear() + 1;
    const r = await resumen(cliente, `?mes=1&anio=${proximoAnio}`);
    assert.equal(r.status, 400);
    assert.match(String(r.datos.message), /mes futuro/);
  });

  it('CP-38 al publicar una solicitud, solicitados sube en 1', async () => {
    const antes = (await resumen(cliente)).datos;
    const r = await api('POST', '/solicitudes', {
      token: cliente,
      body: {
        idCategoria: idPlomeria,
        idZona: idCentro,
        descripcion: 'Ducha sin presión (prueba automática del resumen)',
        direccionExacta: 'Calle Jordán #210',
        montoOfrecido: 120,
        fechaInicioAgendada: enDias(6),
        fotosUrls: [PNG_1X1],
      },
    });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    idSolicitud = r.datos.idSolicitud;
    const despues = (await resumen(cliente)).datos;
    assert.equal(despues.solicitados, antes.solicitados + 1);
    assert.equal(despues.sinActividad, false);
  });

  it('CP-39 al pagar el anticipo, totalPagado sube en ese monto', async () => {
    const total = 120;
    const anticipo = total * 0.25;
    const cotizacion = await api('POST', '/cotizaciones', {
      token: trabajador,
      body: {
        idSolicitud,
        requiereVisita: false,
        costoVisita: 0,
        montoTotalPropuesto: total,
        incluyeMateriales: false,
        fechaInicioAgendada: enDias(6),
        duracionEstimadaMinutos: 60,
      },
    });
    assert.equal(cotizacion.status, 201, JSON.stringify(cotizacion.datos));
    const idCotizacion = cotizacion.datos.idCotizacion ?? cotizacion.datos.cotizacion?.idCotizacion;
    const acepta = await api('PATCH', `/cotizaciones/${idCotizacion}/responder?estado=ACEPTADA`, { token: cliente, body: {} });
    assert.equal(acepta.status, 200, JSON.stringify(acepta.datos));

    const antes = (await resumen(cliente)).datos;
    const pago = await api('POST', '/pagos', {
      token: cliente,
      body: { idSolicitud, tipo: 'ANTICIPO_25', medioPago: 'PASARELA_APP', monto: anticipo },
    });
    assert.equal(pago.status, 201, JSON.stringify(pago.datos));
    const despues = (await resumen(cliente)).datos;

    // Se cancela (con más de 24 h, sin penalización) para liberar la agenda del trabajador y poder repetir las pruebas
    await api('PATCH', `/solicitudes/${idSolicitud}/cancelar`, { token: cliente, body: { motivo: 'CAMBIO_DE_PLANES' } });

    assert.equal(despues.totalPagado, Math.round((antes.totalPagado + anticipo) * 100) / 100);
  });
});
