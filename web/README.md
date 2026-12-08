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

## Contenedor (Nginx)

`Dockerfile` construye la app y la sirve con Nginx sin privilegios (`nginx/default.conf.template`):

- `/` → la SPA (index.html sin cache; archivos con hash, cache de un año) · `/api/` y `/ws` → la API (mismo origen, sin CORS).
- Headers de seguridad en `nginx/seguridad.conf` (CSP sin scripts inline: por eso `inlineCritical` está desactivado).
- API caída → `503 SERVICIO_NO_DISPONIBLE` con `Retry-After`, como la API.
- `nginx/40-config-json.sh` genera `/config.json` desde `COCINA_ESPERA_AMBAR_MIN`, `COCINA_ESPERA_ROJO_MIN` y `AVISO_LISTO_VISIBLE_SEG`; si un valor no es válido, el contenedor no arranca. En desarrollo se usa `public/config.json`. La app lo lee al arrancar con `ConfigService` y, si falla, usa 10/20 min y 30 s.

Despliegue en el local: [`../docs/red-local.md`](../docs/red-local.md).

## Design tokens

Los colores, los tiempos de animación y los tamaños de toque viven **solo** en `src/styles/tokens.css`. La paleta por defecto de Tailwind está anulada: `bg-red-500` no existe; se usa `bg-peligro-600`, `bg-mesa-libre`, `text-texto-suave`, etc.

`scripts/verificar-estilos.mjs` (dentro de `npm run lint`) rechaza:

- valores arbitrarios (`bg-[#fff]`, `text-[13px]`);
- colores literales fuera de `tokens.css`;
- `@angular/animations` (deprecado desde Angular 20.2: se usan `animate.enter`/`animate.leave` y CSS);
- recursos de internet (CDN, fuentes remotas): el sistema funciona sin internet y la fuente Inter va dentro del build.

Utilidades propias: `press` (se hunde al tocar), `elevable` (sube la sombra al pasar el mouse o presionar), `shimmer`, `cascada` (entrada escalonada con `--i`), `duration-fast|base|slow`, `animate-pulso|parpadeo|destello|entrada|salida|sacudir|llenar`, `pb-seguro|pt-seguro|px-seguro` (áreas seguras del iPhone), la variante `tactil:` (`pointer: coarse`), `.cifras` (números de ancho fijo) y `.tema-cocina` (tema oscuro, en `<html>` vía `TemaService`). Con `prefers-reduced-motion` todas las animaciones se apagan.

## Design system (`src/app/shared/ui`)

Catálogo vivo en **`http://localhost:4200/ui`** (solo con `npm start`; no existe en el build de producción).

| Componente | Uso |
| --- | --- |
| `button[appBoton]` | Botón sobre `<button>` nativo: `variante` primario/secundario/exito/peligro/fantasma, `tamano` normal (48 px) o grande (72 px), `bloque`, `cargando` (se deshabilita y anuncia `aria-busy`), `deshabilitado`. Ripple y press. |
| `button[appChip]` | Opción que se activa con un toque (`[(seleccionado)]`), con `aria-pressed` y check. |
| `app-tarjeta`, `button[appTarjeta]` | Superficie; tocable con `interactiva`; `indice` para la entrada en cascada. |
| `app-skeleton` | Marcador decorativo con shimmer (`forma` texto/bloque/circulo, `lineas`). El contenedor lleva `aria-busy`. |
| `app-badge-estado` | Estado con tinte + icono Lucide + texto (`tono` libre/ocupada/listo/pendiente/preparando/hecho/urgente/peligro/neutro, `pulso`). |
| `app-dialogo` | Modal sobre `<dialog>` nativo (foco, Esc, fondo). `modo="hoja"` sube desde abajo en el celular. Acciones con el atributo `acciones`. |
| `app-teclado-numerico` | Teclado de 72 px para PIN y montos; ancho completo hasta 400 px y centrado; emite `digito`, `borrar`, `accion`. |
| `app-indicador-pin` | 4 puntos que se llenan (`cantidad`); nunca muestra los dígitos. Al subir `errores`: sacudida, vibración y rojo. |
| `app-cabecera` + `app-marca` | Cabecera con degradado océano, patrón de olas SVG en línea y logo; proyecta acciones a la derecha. |
| `app-estado-vacio` | Ilustración SVG propia (`plato` / `campana`), título, descripción y una acción. |
| `app-tarjeta-mesa` (`features/mozo/ui`) | Mesa con número grande, estado (tinte + icono + texto), total en soles y minutos; emite `seleccionar`. |
| `ToastService` + `app-toasts` | `exito/error/info/aviso(mensaje, { duracionMs, accion })`; máx. 3; errores como `role="alert"`. |
| `app-splash` + `SplashService` | Splash de la primera carga de la sesión (1,8 s, saltable, nunca con reduced motion). |
| `app-login-vista` (`features/login/ui`) | Login dividido (formulario + panel océano con olas y tarjetas de vidrio); apilado en celular. Emite `entrar({ username, pin })`. Maqueta en `/ui/login`. |
| `vibrar()` (`shared/util/haptica`) | Vibración corta si el navegador la ofrece (iOS no). |
| `formatearSoles()` (`shared/util/formato-dinero`) | Solo formatea el monto que da el backend (`es-PE`, PEN). |

## Estructura

```
src/
├── styles/       tokens.css · base.css · motion.css
└── app/
    ├── core/     auth, http, realtime, config, api (tipos generados), errores, tiempo
    ├── shared/   ui/ (design system) · util/
    └── features/<area>/<pantalla>/  data-access/ · ui/ · pages/
```
