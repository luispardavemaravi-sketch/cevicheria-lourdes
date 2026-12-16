// Levanta un stack Docker descartable con PostgreSQL en tmpfs (puerto 18080), ejecuta Playwright y siempre
// destruye contenedores/redes al terminar (incluso si falla alguna prueba), sin tocar la base local principal.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const WEB_DIR = resolve(import.meta.dirname, '..');
const INFRA_DIR = resolve(WEB_DIR, '..', 'infra');
const PROYECTO = 'cevicheria-e2e';
const BASE_URL = 'http://127.0.0.1:18080';
const COMPOSE_ARGS = [
  'compose',
  '-p',
  PROYECTO,
  '-f',
  resolve(INFRA_DIR, 'docker-compose.yml'),
  '-f',
  resolve(INFRA_DIR, 'docker-compose.e2e.yml'),
  '--profile',
  'full',
];

function ejecutar(comando, args, opciones = {}) {
  const res = spawnSync(comando, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    ...opciones,
  });
  return res.status ?? 1;
}

async function esperarApiLista() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${BASE_URL}/api/v1/productos`);
      if (r.status === 401) {
        return;
      }
    } catch {
      // Todavia arrancando
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`La API E2E no respondio 401 en ${BASE_URL}/api/v1/productos`);
}

let codigo = 1;
try {
  const up = ejecutar('docker', [...COMPOSE_ARGS, 'up', '-d', '--build', '--wait'], {
    cwd: INFRA_DIR,
  });
  if (up !== 0) {
    process.exit(up);
  }
  await esperarApiLista();

  const extraArgs = process.argv.slice(2);
  codigo = ejecutar('npx', ['playwright', 'test', ...extraArgs], {
    cwd: WEB_DIR,
    env: {
      ...process.env,
      E2E_BASE_URL: BASE_URL,
      E2E_ADMIN_USERNAME: 'e2e.admin',
      E2E_ADMIN_PIN: '1234',
      E2E_COMPOSE_PROJECT: PROYECTO,
    },
  });
} finally {
  ejecutar('docker', [...COMPOSE_ARGS, 'down', '-v', '--remove-orphans'], { cwd: INFRA_DIR });
}

process.exit(codigo);
