// Pruebas unitarias de la calculadora de presupuesto (función pura, sin base de datos)
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  calcularPresupuesto,
  validarHoras,
  validarTarifa,
} from '../../dist/common/utils/presupuesto.js';

describe('calcularPresupuesto(): precio por hora x horas', () => {
  it('UT-PR1 multiplica el precio por hora por las horas', () => {
    assert.deepEqual(calcularPresupuesto(60, 3), { tarifaHora: 60, horas: 3, total: 180, anticipo: 45, saldo: 135 });
  });

  it('UT-PR2 acepta medias horas', () => {
    const p = calcularPresupuesto(50, 1.5);
    assert.equal(p.total, 75);
    assert.equal(p.anticipo, 18.75);
    assert.equal(p.saldo, 56.25);
  });

  it('UT-PR3 redondea a 2 decimales y anticipo + saldo = total', () => {
    const p = calcularPresupuesto(45.5, 3.5); // 159.25 -> anticipo 39.8125
    assert.equal(p.total, 159.25);
    assert.equal(p.anticipo, 39.81);
    assert.equal(p.saldo, 119.44);
    assert.equal(Math.round((p.anticipo + p.saldo) * 100) / 100, p.total);
  });

  it('UT-PR4 respeta los límites: 0.5 h y 12 h', () => {
    assert.equal(calcularPresupuesto(40, 0.5).total, 20);
    assert.equal(calcularPresupuesto(40, 12).total, 480);
  });

  it('UT-PR5 lanza error si los datos no son válidos', () => {
    assert.throws(() => calcularPresupuesto(60, 0), /al menos 0.5/);
    assert.throws(() => calcularPresupuesto(60, 13), /más de 12/);
    assert.throws(() => calcularPresupuesto(60, 1.3), /media en media hora/);
    assert.throws(() => calcularPresupuesto(2, 3), /al menos Bs 5/);
  });
});

describe('validaciones de la calculadora', () => {
  it('UT-PR6 validarHoras', () => {
    assert.equal(validarHoras(2), null);
    assert.equal(validarHoras(2.5), null);
    assert.match(validarHoras(-1), /al menos/);
    assert.match(validarHoras(NaN), /número/);
    assert.match(validarHoras(0.25), /al menos/);
    assert.match(validarHoras(2.25), /media en media hora/);
  });

  it('UT-PR7 validarTarifa', () => {
    assert.equal(validarTarifa(60), null);
    assert.equal(validarTarifa(62.5), null);
    assert.match(validarTarifa(4.99), /al menos Bs 5/);
    assert.match(validarTarifa(1001), /más de Bs 1000/);
    assert.match(validarTarifa(10.555), /2 decimales/);
    assert.match(validarTarifa(Infinity), /número/);
  });
});
