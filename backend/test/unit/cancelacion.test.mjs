// Pruebas unitarias de la regla de penalización por cancelación (RN-12).
// Se ejecutan sobre el código compilado (dist) con el runner nativo de Node:  npm test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { calcularPenalizacion } from '../../dist/common/utils/cancelacion.js';

// Resultados esperados cuando la cancelación está permitida
const sinPenalizacion = (reembolso) => ({
  puedeCancelar: true,
  razonBloqueo: null,
  porcentajePenalizacion: 0,
  montoPenalizacion: 0,
  montoReembolso: reembolso,
});
const penalizacionTotal = (monto) => ({
  puedeCancelar: true,
  razonBloqueo: null,
  porcentajePenalizacion: 100,
  montoPenalizacion: monto,
  montoReembolso: 0,
});

describe('calcularPenalizacion(): cancelación sin anticipo pagado', () => {
  for (const estado of ['PENDIENTE', 'BAJO_REVISION']) {
    it(`${estado}: se puede cancelar sin penalización, aunque falten pocas horas`, () => {
      assert.deepEqual(calcularPenalizacion(estado, null, null), sinPenalizacion(0));
      assert.deepEqual(calcularPenalizacion(estado, null, 5), sinPenalizacion(0));
    });
  }

  it('APROBADO sin anticipo: 0%, aunque falten pocas horas', () => {
    assert.deepEqual(calcularPenalizacion('APROBADO', null, 5), sinPenalizacion(0));
  });
});

describe('calcularPenalizacion(): APROBADO con anticipo pagado', () => {
  it('con 48 h de anticipación: 0% y reembolso total', () => {
    assert.deepEqual(calcularPenalizacion('APROBADO', 50, 48), sinPenalizacion(50));
  });

  it('con exactamente 24 h: 0% (el límite favorece al cliente)', () => {
    assert.deepEqual(calcularPenalizacion('APROBADO', 50, 24), sinPenalizacion(50));
  });

  it('con 23.99 h: 100% (justo debajo del límite)', () => {
    assert.deepEqual(calcularPenalizacion('APROBADO', 50, 23.99), penalizacionTotal(50));
  });

  it('con 5 h: 100% y reembolso 0', () => {
    assert.deepEqual(calcularPenalizacion('APROBADO', 50, 5), penalizacionTotal(50));
  });

  it('con la fecha ya pasada (horas negativas): 100%', () => {
    assert.deepEqual(calcularPenalizacion('APROBADO', 50, -3), penalizacionTotal(50));
  });

  it('sin fecha agendada: 0% y reembolso total', () => {
    assert.deepEqual(calcularPenalizacion('APROBADO', 50, null), sinPenalizacion(50));
  });
});

describe('calcularPenalizacion(): estados que no permiten cancelar', () => {
  const razones = {
    EN_PROCESO: /ya inició el servicio/,
    FINALIZADO: /ya finalizó/,
    CANCELADO: /ya fue cancelada/,
    FUERA_DE_TIEMPO: /caducó/,
  };
  for (const [estado, razon] of Object.entries(razones)) {
    it(`${estado}: no se puede y explica la razón`, () => {
      const r = calcularPenalizacion(estado, 50, 48);
      assert.equal(r.puedeCancelar, false);
      assert.match(r.razonBloqueo, razon);
      assert.equal(r.porcentajePenalizacion, 0);
      assert.equal(r.montoPenalizacion, 0);
      assert.equal(r.montoReembolso, 0);
    });
  }
});

describe('calcularPenalizacion(): redondeo', () => {
  it('redondea los montos a 2 decimales', () => {
    assert.equal(calcularPenalizacion('APROBADO', 33.333, 5).montoPenalizacion, 33.33);
    assert.equal(calcularPenalizacion('APROBADO', 33.333, 48).montoReembolso, 33.33);
    assert.equal(calcularPenalizacion('APROBADO', 66.666, 5).montoPenalizacion, 66.67);
    assert.equal(calcularPenalizacion('APROBADO', 1.005, 48).montoReembolso, 1.01);
  });
});
