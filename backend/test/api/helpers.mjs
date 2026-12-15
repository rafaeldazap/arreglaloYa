// Utilidades para las pruebas de integración de la API.
// Requieren el backend corriendo (npm run start:dev) con las cuentas de prueba creadas por la semilla.
export const BASE = process.env.API_URL ?? 'http://localhost:8080/api/v1';

export async function api(metodo, ruta, { token, body } = {}) {
  const res = await fetch(BASE + ruta, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const texto = await res.text();
  let datos = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    datos = texto;
  }
  return { status: res.status, datos };
}

export async function login(correo, password = '123456') {
  const r = await api('POST', '/auth/login', { body: { correo, password } });
  if (!r.datos?.token) throw new Error(`No se pudo iniciar sesión con ${correo}: ${r.status} ${JSON.stringify(r.datos)}`);
  return r.datos.token;
}

// Fecha ISO dentro de N días a las 10:00 (hora de Bolivia)
export function enDias(dias, hora = 10) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dias);
  d.setUTCHours(hora + 4, 0, 0, 0);
  return d.toISOString();
}

// Imagen PNG mínima (1x1) en base64 para los documentos
export const PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
