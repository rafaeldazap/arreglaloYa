// Pruebas unitarias de la regla "Servicios relacionados" (examen final).  npm test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_SERVICIOS_RELACIONADOS,
  aServicioRelacionado,
  seleccionarRelacionados,
} from '../../dist/common/utils/relacionados.js';

const solicitud = (id, idCategoria, dia, extra = {}) => ({
  idSolicitud: id,
  descripcion: `Servicio ${id}`,
  estado: 'PENDIENTE',
  montoOfrecido: '100.00',
  fechaCreacion: new Date(`2026-12-${String(dia).padStart(2, '0')}T12:00:00Z`),
  categoria: { idCategoria, nombre: idCategoria === 1 ? 'Plomería' : 'Electricidad' },
  zona: { nombre: 'Sopocachi' },
  direccionExacta: 'Calle Falsa 123',
  ...extra,
});

describe('seleccionarRelacionados()', () => {
  it('el máximo es 3', () => {
    assert.equal(MAX_SERVICIOS_RELACIONADOS, 3);
  });

  it('devuelve como máximo 3, los más recientes primero', () => {
    const lista = [1, 2, 3, 4, 5].map((i) => solicitud(i, 1, i));
    const r = seleccionarRelacionados(lista, 99, 1);
    assert.deepEqual(r.map((x) => x.idSolicitud), [5, 4, 3]);
  });

  it('excluye el servicio consultado', () => {
    const lista = [solicitud(10, 1, 1), solicitud(11, 1, 2), solicitud(12, 1, 3)];
    const r = seleccionarRelacionados(lista, 12, 1);
    assert.deepEqual(r.map((x) => x.idSolicitud), [11, 10]);
    assert.ok(!r.some((x) => x.idSolicitud === 12));
  });

  it('solo incluye la misma categoría', () => {
    const lista = [solicitud(1, 1, 1), solicitud(2, 2, 2), solicitud(3, 1, 3)];
    const r = seleccionarRelacionados(lista, 99, 1);
    assert.deepEqual(r.map((x) => x.idSolicitud), [3, 1]);
  });

  it('sin otras solicitudes devuelve una lista vacía (no falla)', () => {
    assert.deepEqual(seleccionarRelacionados([], 1, 1), []);
    assert.deepEqual(seleccionarRelacionados([solicitud(1, 1, 1)], 1, 1), []);
  });
});

describe('aServicioRelacionado()', () => {
  it('no expone la dirección exacta (RN-11) y convierte el monto a número', () => {
    const r = aServicioRelacionado(solicitud(1, 1, 1));
    assert.equal('direccionExacta' in r, false);
    assert.equal(r.montoOfrecido, 100);
    assert.equal(r.categoria, 'Plomería');
    assert.equal(r.trabajador, null);
  });

  it('incluye el nombre del trabajador si existe', () => {
    const r = aServicioRelacionado(solicitud(1, 1, 1, { trabajador: { usuario: { nombreCompleto: 'Juan Mamani' } } }));
    assert.equal(r.trabajador, 'Juan Mamani');
  });
});
