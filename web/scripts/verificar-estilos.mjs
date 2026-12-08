// Reglas del frontend que ESLint no cubre en plantillas y CSS (CLAUDE.md, seccion Frontend):
//  - regla 9: colores y valores arbitrarios de Tailwind solo por token (valores literales solo en styles/tokens.css);
//  - regla 1: nada de @angular/animations;
//  - regla 15: nada de recursos de internet (CDN, fuentes remotas).
// Uso: node scripts/verificar-estilos.mjs  (sale con codigo 1 si encuentra algo).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const RAIZ = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const SRC = join(RAIZ, 'src');
const TOKENS = 'src/styles/tokens.css';

const reglas = [
  {
    nombre: 'valor arbitrario de Tailwind (usa un token)',
    // bg-[#fff], text-[13px], w-[calc(...)]: cualquier utilidad con corchetes.
    patron: /(?<![\w$.])(?:[a-z][\w-]*:)*!?-?[a-z][\w-]*-\[[^\]\s]+\]/g,
    aplica: (ruta) => /\.(html|ts)$/.test(ruta),
  },
  {
    nombre: 'color literal fuera de tokens.css',
    patron: /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/g,
    aplica: (ruta) => /\.(css|html|ts)$/.test(ruta) && ruta !== TOKENS,
    // <meta name="theme-color"> no acepta variables CSS: unica excepcion (= primary-700).
    ignora: (linea) => linea.includes('name="theme-color"'),
  },
  {
    nombre: '@angular/animations esta deprecado (usa animate.enter/animate.leave o CSS)',
    patron: /@angular\/animations|provideAnimations(?:Async)?\(/g,
    aplica: (ruta) => /\.ts$/.test(ruta),
  },
  {
    nombre: 'recurso de internet (el sistema funciona sin internet)',
    patron: /(?:url\(\s*['"]?|(?:src|href)\s*=\s*['"]|@import\s+['"])https?:\/\//g,
    aplica: (ruta) => /\.(css|html|ts)$/.test(ruta),
  },
];

function* archivos(dir) {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) {
      yield* archivos(ruta);
    } else if (!nombre.endsWith('.d.ts')) {
      yield ruta;
    }
  }
}

const hallazgos = [];
for (const absoluta of archivos(SRC)) {
  const ruta = relative(RAIZ, absoluta).split(sep).join('/');
  const lineas = readFileSync(absoluta, 'utf8').split(/\r?\n/);
  for (const regla of reglas) {
    if (!regla.aplica(ruta)) continue;
    lineas.forEach((linea, i) => {
      if (regla.ignora?.(linea)) return;
      for (const m of linea.matchAll(regla.patron)) {
        hallazgos.push(`${ruta}:${i + 1}  ${regla.nombre}: ${m[0]}`);
      }
    });
  }
}

if (hallazgos.length > 0) {
  process.stderr.write(
    `verificar-estilos: ${hallazgos.length} problema(s)\n${hallazgos.join('\n')}\n`,
  );
  process.exit(1);
}
process.stdout.write('verificar-estilos: OK\n');
