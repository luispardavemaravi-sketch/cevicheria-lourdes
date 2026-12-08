// DoD del frontend: bundle inicial <= 250 kB gzip. Los budgets de Angular miden bytes sin comprimir,
// asi que este script comprime los archivos iniciales (los que index.html carga) y suma.
// Uso: despues de `ng build`: node scripts/verificar-bundle.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMITE_KB = 250;
const SALIDA = new URL('../dist/cevicheria-web/browser/', import.meta.url);
const dir = SALIDA.pathname.replace(/^\/([A-Za-z]:)/, '$1');

const index = readFileSync(join(dir, 'index.html'), 'utf8');
const iniciales = [...index.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
const unicos = [...new Set(iniciales)];
if (iniciales.length === 0) {
  process.stderr.write(
    'verificar-bundle: index.html no referencia ningun .js/.css (corre ng build primero)\n',
  );
  process.exit(1);
}

let total = 0;
for (const archivo of unicos) {
  const kb = gzipSync(readFileSync(join(dir, archivo)), { level: 9 }).length / 1024;
  total += kb;
  process.stdout.write(`  ${archivo.padEnd(40)} ${kb.toFixed(1).padStart(7)} kB gzip\n`);
}
process.stdout.write(
  `verificar-bundle: inicial ${total.toFixed(1)} kB gzip (limite ${LIMITE_KB} kB)\n`,
);
if (total > LIMITE_KB) {
  process.exit(1);
}
