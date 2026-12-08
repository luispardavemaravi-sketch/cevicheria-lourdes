# web — Frontend de Cevichería Lourdes

Angular 22 (standalone, zoneless, signals) + Tailwind CSS 4. Las reglas, los tokens y el orden de las historias están en la sección **Frontend** de [`../CLAUDE.md`](../CLAUDE.md).

## Desarrollo

```bash
npm ci
npm start                 # http://localhost:4200; /api y /ws van por proxy a http://localhost:8080
```

La API tiene que estar corriendo, con `WS_ALLOWED_ORIGINS=http://localhost:4200` (ver el README raíz).

## Scripts

| Script | Qué hace |
| --- | --- |
| `npm run lint` | ESLint (Angular, plantillas, accesibilidad) + `scripts/verificar-estilos.mjs` |
| `npm test` | Pruebas de componentes y servicios con Vitest |
| `npm run build` | Build de producción + `scripts/verificar-bundle.mjs` (inicial ≤ 250 kB gzip) |
| `npm run e2e` | Playwright + axe en 3 dispositivos: celular 390×844, tablet 1024×768, cocina 1920×1080 |
| `npm run api:types` | Regenera `src/app/core/api/schema.d.ts` desde `http://localhost:8080/v3/api-docs` |

`npm run e2e` levanta `ng serve` solo. Para probar contra el stack completo de docker compose: `E2E_BASE_URL=http://localhost npm run e2e`.

## Design tokens

Los colores, los tiempos de animación y los tamaños de toque viven **solo** en `src/styles/tokens.css`. La paleta por defecto de Tailwind está anulada: `bg-red-500` no existe; se usa `bg-peligro-600`, `bg-mesa-libre`, `text-texto-suave`, etc.

`scripts/verificar-estilos.mjs` (dentro de `npm run lint`) rechaza:

- valores arbitrarios (`bg-[#fff]`, `text-[13px]`);
- colores literales fuera de `tokens.css`;
- `@angular/animations` (deprecado desde Angular 20.2: se usan `animate.enter`/`animate.leave` y CSS);
- recursos de internet (CDN, fuentes remotas): el sistema funciona sin internet y la fuente Inter va dentro del build.

Utilidades propias: `press` (se hunde al tocar), `cascada` (entrada escalonada con `--i`), `duration-fast|base|slow`, `animate-pulso|parpadeo|destello|entrada|salida`, `.cifras` (números de ancho fijo) y `.tema-cocina` (tema oscuro). Con `prefers-reduced-motion` todas las animaciones se apagan.

## Estructura

```
src/
├── styles/       tokens.css · base.css · motion.css
└── app/
    ├── core/     auth, http, realtime, config, api (tipos generados), errores, tiempo
    ├── shared/   ui/ (design system) · util/
    └── features/<area>/<pantalla>/  data-access/ · ui/ · pages/
```
