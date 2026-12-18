// Pruebas unitarias del resumen mensual del cliente (funciones puras).
// Se ejecutan sobre el código compilado (dist) con el runner nativo de Node:  npm test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { rangoMesBolivia, mesActualBolivia, esMesFuturo, armarResumen } from '../../dist/common/utils/resumen.js';

const sinConteos = { solicitados: 0, completados: 0, cancelados: 0 };

describe('rangoMesBolivia(): un mes en hora de Bolivia (UTC-4)', () => {
  it('diciembre 2026 va de 2026-12-01T04:00Z a 2027-01-01T04:00Z', () => {
    const { desde, hasta } = rangoMesBolivia(2026, 12);
    assert.equal(desde.toISOString(), '2026-12-01T04:00:00.000Z');
    assert.equal(hasta.toISOString(), '2027-01-01T04:00:00.000Z');
  });

  it('enero 2027 empieza donde termina diciembre 2026', () => {
    const { desde, hasta } = rangoMesBolivia(2027, 1);
    assert.equal(desde.toISOString(), '2027-01-01T04:00:00.000Z');
    assert.equal(hasta.toISOString(), '2027-02-01T04:00:00.000Z');
  });

  it('febrero de un año bisiesto tiene 29 días', () => {
    assert.equal(rangoMesBolivia(2028, 2).hasta.toISOString(), '2028-03-01T04:00:00.000Z');
  });
});

describe('mesActualBolivia() y esMesFuturo()', () => {
  it('las 23:00 de Bolivia del último día siguen en ese mes', () => {
    // 31/12/2026 23:00 en Bolivia = 01/01/2027 03:00 UTC
    assert.deepEqual(mesActualBolivia(new Date('2027-01-01T03:00:00Z')), { anio: 2026, mes: 12 });
  });

  it('a las 00:00 de Bolivia ya es el mes siguiente', () => {
    assert.deepEqual(mesActualBolivia(new Date('2027-01-01T04:00:00Z')), { anio: 2027, mes: 1 });
  });

  it('el mes actual y los anteriores no son futuros; el siguiente sí', () => {
    const ahora = new Date('2026-12-17T15:00:00Z');
    assert.equal(esMesFuturo(2026, 12, ahora), false);
    assert.equal(esMesFuturo(2026, 1, ahora), false);
    assert.equal(esMesFuturo(2025, 12, ahora), false);
    assert.equal(esMesFuturo(2027, 1, ahora), true);
  });
});

describe('armarResumen()', () => {
  it('sin datos devuelve ceros y sinActividad true', () => {
    assert.deepEqual(armarResumen(sinConteos, 0, 0), {
      solicitados: 0,
      completados: 0,
      cancelados: 0,
      totalPagado: 0,
      totalReembolsado: 0,
      totalGastado: 0,
      sinActividad: true,
    });
  });

  it('con una solicitud o un pago ya hay actividad', () => {
    assert.equal(armarResumen({ ...sinConteos, solicitados: 1 }, 0, 0).sinActividad, false);
    assert.equal(armarResumen(sinConteos, 50, 0).sinActividad, false);
  });

  it('el gasto es lo pagado menos lo reembolsado', () => {
    const r = armarResumen({ solicitados: 3, completados: 1, cancelados: 1 }, 250, 50);
    assert.equal(r.totalGastado, 200);
    assert.equal(r.solicitados, 3);
  });

  it('redondea los montos a 2 decimales', () => {
    const r = armarResumen(sinConteos, 10.005, 0.1 + 0.2);
    assert.equal(r.totalPagado, 10.01);
    assert.equal(r.totalReembolsado, 0.3);
    assert.equal(r.totalGastado, 9.71);
  });

  it('el gasto nunca es negativo (reembolso de un pago de un mes anterior)', () => {
    assert.equal(armarResumen({ ...sinConteos, cancelados: 1 }, 0, 50).totalGastado, 0);
    assert.equal(armarResumen(sinConteos, 20, 50).totalGastado, 0);
  });
});
