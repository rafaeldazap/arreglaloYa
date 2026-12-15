// Pruebas de validación de datos (DTO + class-validator), igual que hace el ValidationPipe de NestJS
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { LoginDto, RegistroTrabajadorDto } from '../../dist/modules/auth/dto/auth.dto.js';
import { CambiarPasswordDto, ActualizarPerfilDto } from '../../dist/modules/auth/dto/perfil.dto.js';
import { FiltroEstadisticasDto } from '../../dist/modules/estadisticas/dto/filtro-estadisticas.dto.js';
import { ActualizarServiciosDto } from '../../dist/modules/trabajadores/dto/actualizar-servicios.dto.js';

// Devuelve los nombres de los campos con error
async function errores(Clase, datos) {
  const lista = await validate(plainToInstance(Clase, datos));
  return lista.map((e) => e.property).sort();
}

describe('LoginDto', () => {
  it('acepta correo y contraseña válidos', async () => {
    assert.deepEqual(await errores(LoginDto, { correo: 'cliente@demo.com', password: '123456' }), []);
  });
  it('rechaza un correo mal escrito', async () => {
    assert.ok((await errores(LoginDto, { correo: 'cliente-demo.com', password: '123456' })).includes('correo'));
  });
});

describe('RegistroTrabajadorDto', () => {
  const valido = {
    nombreCompleto: 'Pedro Choque',
    correo: 'pedro@prueba.com',
    password: 'pedro2026',
    ciNumero: '6789123',
    categoriasIds: [1],
    zonasIds: [1],
    urlCi: 'data:image/jpeg;base64,AAAA',
    urlAntecedentes: 'data:application/pdf;base64,AAAA',
  };
  it('acepta un registro completo', async () => {
    assert.deepEqual(await errores(RegistroTrabajadorDto, valido), []);
  });
  it('exige CI y antecedentes', async () => {
    const { urlCi, urlAntecedentes, ...sinDocs } = valido;
    assert.deepEqual(await errores(RegistroTrabajadorDto, sinDocs), ['urlAntecedentes', 'urlCi']);
  });
  it('exige al menos una especialidad y una zona', async () => {
    assert.deepEqual(await errores(RegistroTrabajadorDto, { ...valido, categoriasIds: [], zonasIds: [] }), [
      'categoriasIds',
      'zonasIds',
    ]);
  });
  it('rechaza contraseñas de menos de 6 caracteres', async () => {
    assert.deepEqual(await errores(RegistroTrabajadorDto, { ...valido, password: '123' }), ['password']);
  });
});

describe('Mi cuenta', () => {
  it('teléfono con letras no es válido', async () => {
    assert.deepEqual(await errores(ActualizarPerfilDto, { telefono: 'abc' }), ['telefono']);
  });
  it('la nueva contraseña debe tener 6+ caracteres', async () => {
    assert.deepEqual(await errores(CambiarPasswordDto, { passwordActual: '123456', passwordNueva: '12' }), [
      'passwordNueva',
    ]);
  });
  it('el trabajador debe dejar al menos una especialidad y una zona', async () => {
    assert.deepEqual(await errores(ActualizarServiciosDto, { categoriasIds: [], zonasIds: [2] }), ['categoriasIds']);
  });
});

describe('FiltroEstadisticasDto', () => {
  it('acepta filtros válidos', async () => {
    assert.deepEqual(
      await errores(FiltroEstadisticasDto, { desde: '2026-11-01', hasta: '2026-11-30', idCategoria: '1', agrupacion: 'mes' }),
      [],
    );
  });
  it('rechaza fecha inválida, id negativo y agrupación desconocida', async () => {
    assert.deepEqual(
      await errores(FiltroEstadisticasDto, { desde: '30/11/2026', idZona: '-2', agrupacion: 'anio' }),
      ['agrupacion', 'desde', 'idZona'],
    );
  });
});
