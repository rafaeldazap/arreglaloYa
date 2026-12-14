// Pruebas unitarias de funciones puras y reglas de negocio.
// Se ejecutan sobre el código compilado (dist) con el runner nativo de Node:  npm test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { porcentaje } from '../../dist/modules/estadisticas/estadisticas.service.js';
import { inicioDelDiaBolivia, esDiaPasado } from '../../dist/common/utils/fechas.js';
import { PATRON_DOCUMENTO } from '../../dist/common/validators/documento.validator.js';
import { sanitizeSolicitud } from '../../dist/common/serializers/entity-sanitizer.js';

describe('porcentaje() del panel de estadísticas', () => {
  it('calcula el porcentaje con un decimal', () => {
    assert.equal(porcentaje(1, 3), 33.3);
    assert.equal(porcentaje(25, 80), 31.3);
    assert.equal(porcentaje(80, 80), 100);
  });

  it('devuelve 0 cuando no hay solicitudes (no divide entre cero)', () => {
    assert.equal(porcentaje(0, 0), 0);
    assert.equal(porcentaje(5, 0), 0);
  });
});

describe('fechas en hora de Bolivia (UTC-4)', () => {
  it('el día empieza a las 04:00 UTC', () => {
    const ahora = new Date('2026-12-14T15:30:00Z'); // 11:30 en Bolivia
    assert.equal(inicioDelDiaBolivia(ahora).toISOString(), '2026-12-14T04:00:00.000Z');
  });

  it('a las 23:00 de Bolivia todavía es el mismo día', () => {
    const ahora = new Date('2026-12-15T03:00:00Z'); // 14/12 23:00 en Bolivia
    assert.equal(inicioDelDiaBolivia(ahora).toISOString(), '2026-12-14T04:00:00.000Z');
  });

  it('esDiaPasado: ayer sí, hoy y mañana no', () => {
    const ahora = new Date('2026-12-14T15:00:00Z');
    assert.equal(esDiaPasado(new Date('2026-12-13T13:00:00Z'), ahora), true);
    assert.equal(esDiaPasado(new Date('2026-12-14T13:00:00Z'), ahora), false);
    assert.equal(esDiaPasado(new Date('2026-12-15T13:00:00Z'), ahora), false);
  });
});

describe('formato de documentos del trabajador', () => {
  it('acepta imágenes, PDF en base64 y URLs http(s)', () => {
    for (const ok of [
      'data:image/jpeg;base64,AAAA',
      'data:image/png;base64,AAAA',
      'data:application/pdf;base64,AAAA',
      'https://ejemplo.com/ci.jpg',
    ]) {
      assert.match(ok, PATRON_DOCUMENTO, ok);
    }
  });

  it('rechaza otros tipos de archivo', () => {
    for (const mal of ['data:text/html;base64,AAAA', 'data:image/svg+xml;base64,AAAA', 'javascript:alert(1)', 'ci.jpg']) {
      assert.doesNotMatch(mal, PATRON_DOCUMENTO, mal);
    }
  });
});

describe('privacidad de la dirección (sanitizeSolicitud)', () => {
  const cliente = { idUsuario: 1, rol: 'CLIENTE', nombreCompleto: 'María López' };
  const trabajadorUsuario = { idUsuario: 2, rol: 'TRABAJADOR', nombreCompleto: 'Juan Mamani' };
  const otroTrabajador = { idUsuario: 3, rol: 'TRABAJADOR', nombreCompleto: 'Rosa Quispe' };
  const admin = { idUsuario: 9, rol: 'ADMIN', nombreCompleto: 'Admin' };
  const solicitud = (estado) => ({
    idSolicitud: 10,
    descripcion: 'Fuga',
    direccionExacta: 'Calle Jordán #210',
    estado,
    cliente,
    trabajador: { idPerfil: 1, usuario: trabajadorUsuario },
    fotos: [],
  });

  it('el cliente dueño siempre ve su dirección', () => {
    assert.equal(sanitizeSolicitud(solicitud('PENDIENTE'), cliente).direccionExacta, 'Calle Jordán #210');
  });

  it('un trabajador que solo está cotizando NO ve la dirección', () => {
    assert.notEqual(sanitizeSolicitud(solicitud('PENDIENTE'), otroTrabajador).direccionExacta, 'Calle Jordán #210');
    assert.notEqual(sanitizeSolicitud(solicitud('PENDIENTE'), trabajadorUsuario).direccionExacta, 'Calle Jordán #210');
  });

  it('el trabajador asignado la ve recién cuando está APROBADO o EN_PROCESO', () => {
    assert.equal(sanitizeSolicitud(solicitud('APROBADO'), trabajadorUsuario).direccionExacta, 'Calle Jordán #210');
    assert.equal(sanitizeSolicitud(solicitud('EN_PROCESO'), trabajadorUsuario).direccionExacta, 'Calle Jordán #210');
    assert.notEqual(sanitizeSolicitud(solicitud('FINALIZADO'), trabajadorUsuario).direccionExacta, 'Calle Jordán #210');
  });

  it('el administrador siempre la ve', () => {
    assert.equal(sanitizeSolicitud(solicitud('PENDIENTE'), admin).direccionExacta, 'Calle Jordán #210');
  });
});
