# CLAUDE.md — Cevichería Lourdes · Sistema de Pedidos y Caja

Lee este archivo completo antes de escribir código. Es la especificación y la ley del proyecto.

## Contexto

Cevichería de 14 mesas en Lima. Atiende 7:30–15:00. Lunes a viernes trabajan 2 personas; sábado y domingo, 5 (100–200 pedidos el domingo).
La cocina está en el 2.º piso: pedidos y avisos le llegan por pantalla (WebSocket). Se cobra al final en mesa; para llevar se cobra ANTES de cocinar.
Pagos: efectivo y Yape (sin integración por API). Moneda: soles (PEN).

## Stack (no se cambia)

Java 25 LTS · Spring Boot 3.5.x · Spring Web, Validation, Security, Data JPA, WebSocket (STOMP) · PostgreSQL 17 · Flyway · MapStruct · springdoc-openapi · JUnit 5, Mockito, AssertJ, Testcontainers, ArchUnit · Maven wrapper (`./mvnw`) · Docker.
Para JWT usa `spring-boot-starter-oauth2-resource-server` (Nimbus, HS256, secreto en `JWT_SECRET`, ≥ 32 bytes). No agregues otras librerías sin justificarlo en el PR.

## Comandos

- Pruebas completas: `cd api && ./mvnw verify` (necesita Docker para Testcontainers).
- Base local: `cd infra && docker compose --env-file ../.env up -d db`.

## Arquitectura hexagonal (violación = rechazo)

```
pe.cevicherialourdes.<contexto>/
├── domain/model/        entidades y value objects puros
├── domain/exception/    (usa las de shared: RecursoNoEncontrado 404, ConflictoNegocio 409, ReglaNegocio 422)
├── domain/port/in/      interfaces de casos de uso
├── domain/port/out/     interfaces de repositorios y notificadores
├── application/usecase/ implementación de port/in; @Transactional SOLO aquí
└── infrastructure/
    ├── adapter/in/web/        controllers, DTO request/response (record + Bean Validation), mappers
    ├── adapter/out/persistence/ @Entity, Spring Data repos, adaptadores que implementan port/out
    ├── adapter/out/ws/        publicación STOMP
    └── config/
```

Contextos: `identidad`, `carta`, `pedidos`, `cocina`, `caja`, `gastos`, `reportes`, `avisos`, `shared` (ya existe).

1. `domain` no importa `org.springframework.*`, `jakarta.persistence.*`, `org.hibernate.*` ni Jackson. `ArchitectureTest` lo verifica: nunca lo debilites.
2. Controller: recibe DTO con `@Valid`, llama al puerto in, devuelve DTO. Cero lógica, cero repositorios.
3. Nunca expongas `@Entity` en la API.
4. Invariantes dentro del dominio con métodos con intención (`cuenta.pagar(...)`, `pedido.marcarListo()`); sin setters públicos.
5. Inyección por constructor. Prohibido `@Autowired` en campo.
6. Dinero: value object `Dinero` sobre `BigDecimal` escala 2, `RoundingMode.HALF_UP`. Nunca `double`/`float`. Totales siempre calculados en backend.
7. Fechas: siempre desde el bean `Clock` (America/Lima). Nunca `LocalDate.now()` sin `Clock`.
8. Listados paginados con `Paginacion`/`Pagina` de `shared`; `Pageable` solo dentro del adaptador de persistencia. Nunca `findAll()` sin límite.
9. Errores: lanza las excepciones de `shared.domain.exception` con código `MAYUSCULAS_CON_GUION`. El `GlobalExceptionHandler` existente devuelve ProblemDetail. No lo dupliques. En `@ApiResponse` de error no declares `content`: el `OpenApiCustomizer` de `OpenApiConfig` documenta toda 4xx/5xx como ProblemDetail.
10. Eventos a WebSocket solo DESPUÉS del commit: `@TransactionalEventListener(phase = AFTER_COMMIT)`.
11. Concurrencia de cobro: `@Version` en `cuenta` (bloqueo optimista).
12. Logs con SLF4J, sin `System.out`, sin PIN, JWT ni datos personales.
13. Esquema: toda migración que ya está en `main` es inmutable. Cambios = nueva migración con el siguiente número. `ddl-auto=validate`.

## Definition of Done de cada historia

- [ ] Criterios de aceptación cubiertos por pruebas.
- [ ] Unitarias del dominio y del caso de uso (puertos out con Mockito).
- [ ] `@WebMvcTest` del controller: éxito, 400 por validación, 401/403 por rol, 404/409/422 por negocio.
- [ ] Si toca persistencia: prueba `*IT` con Testcontainers.
- [ ] `./mvnw verify` en verde.
- [ ] Tests de integración corridos en local (Docker arriba), no solo en CI.
- [ ] Endpoint visible en Swagger con su rol documentado.
- [ ] Un commit por historia: `feat(<contexto>): <qué> [HU-XX]`.

## Roles

`ADMIN` (mamá) hereda todo lo de `MOZO` y de `COCINA` (RN-16, usa `RoleHierarchy`: ADMIN > MOZO, ADMIN > COCINA). `COCINA` (papá). `MOZO` (hijos los fines de semana). MOZO y COCINA no se heredan entre sí. En la tabla de la API, un endpoint de MOZO o de COCINA también lo puede usar ADMIN.

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-01 | Precio fijo: quitar acompañamientos no cambia el precio |
| RN-02 | El precio se congela en `detalle_pedido.precio_unitario` al registrar |
| RN-03 | Para llevar se paga antes de entrar a la cola de cocina |
| RN-04 | Mesa se paga al final; máximo una cuenta abierta por mesa |
| RN-05 | Táper S/ 1.00 solo en cuentas de MESA; en PARA_LLEVAR → 422 `TAPER_SOLO_EN_MESA` |
| RN-06 | Productos con `requiere_cocina = false` (bebidas, táper) no van a la cola |
| RN-07 | Pago EFECTIVO o YAPE; en pago mixto la suma == total |
| RN-08 | Efectivo: recibido ≥ monto; vuelto lo calcula el backend |
| RN-09 | Cuenta PAGADA es inmutable; solo pagadas suman en reportes |
| RN-10 | Solo ADMIN anula ítems, con motivo; anulación lógica y auditada |
| RN-11 | Una caja por día; sin caja abierta no hay cobro (409 `CAJA_NO_ABIERTA`); no se cierra con cuentas abiertas de cualquier día (409 `CUENTAS_ABIERTAS` con la lista: id, tipo, mesa o cliente, total, creadaEn); no se reabre |
| RN-12 | Ganancia mes = ventas pagadas − gastos diarios − gastos fijos del mes |
| RN-13 | 14 mesas (1–14); mesa ocupada no admite otra cuenta (409 `MESA_OCUPADA`) |
| RN-14 | Día operativo en America/Lima |
| RN-15 | No se duplica un aviso de insumo mientras haya uno no LISTO del mismo insumo |
| RN-16 | ADMIN tiene todos los permisos de MOZO y de COCINA |
| RN-17 | Pedido sin ítems de cocina nace ENTREGADO (lo decide `Pedido.nuevo(...)`); `creado_en` = `entregado_en`, `listo_en` = null |
| RN-18 | Solo cuentas de MESA admiten nuevos pedidos (HU-10); en PARA_LLEVAR → 422 `CUENTA_NO_ES_DE_MESA` |
| RN-19 | Un aviso nuevo del mismo insumo con MAYOR prioridad escala el existente (200 + republica en `/topic/avisos`); igual o menor → 409 `AVISO_YA_PENDIENTE` |
| RN-20 | Solo ADMIN anula una cuenta, con motivo obligatorio (máx. 200), y solo si está ABIERTA (PAGADA → 409). Queda ANULADA, inmutable y sin sumar en ventas (RN-09). Auditoría: `anulada_por` (JWT), `anulada_en` (Clock), motivo. Si es de mesa, libera la mesa y publica `/topic/mesas` después del commit. Lo ya preparado en cocina no se revierte |

## Historias por sprint (orden obligatorio)

**Sprint 1** (cerrado, v0.1.0)
- HU-01 Login con usuario + PIN de 4 dígitos → JWT (8 h). 5 fallos seguidos bloquean 5 min (423 `USUARIO_BLOQUEADO`). Usuario desactivado no entra. Crea el primer ADMIN al arrancar si no existe ninguno, desde `ADMIN_USERNAME`/`ADMIN_PIN` (si faltan, no lo crea y lo registra en log como WARN).
- HU-03 CRUD de productos con categoría y precio; nombre único; precio > 0.
- HU-04 Presentaciones de bebidas con precio propio; pedir una bebida exige presentación.
- HU-05 Acompañamientos por plato (sin precio).

**Sprint 2**
- HU-07 Pedido de mesa: abre la cuenta si la mesa está libre; publica comanda en `/topic/cocina` (salvo RN-17). Incluye la configuración del WebSocket.
- HU-08 Pedido para llevar: nombre obligatorio (máx. 30); queda PENDIENTE de pago y NO va a cocina hasta pagarse. Brecha conocida hasta HU-19 (ver `docs/decisiones.md`).
- HU-09 Quitar acompañamientos y nota (máx. 80) por ítem.
- HU-10 Agregar ítems a una cuenta de mesa abierta (nuevo pedido, misma cuenta); RN-18.

**Sprint 3**
- HU-14 Cola de cocina: pedidos PENDIENTE en orden de llegada con minutos de espera.
- HU-15 Marcar LISTO (solo desde PENDIENTE, si no 409); se puede deshacer en 10 s.
- HU-28 Enviar aviso de insumo (NORMAL/URGENTE) → `/topic/avisos`.
- HU-29 Atender aviso: PENDIENTE → PREPARANDO → LISTO.
- HU-30 CRUD de insumos avisables (reordenar, desactivar).

**Sprint 4**
- HU-17 Porciones vendidas y pendientes del día por plato.
- HU-18 Abrir caja con sencillo inicial.
- HU-19 Cobrar cuenta (efectivo con vuelto / Yape con nro. de operación opcional); libera la mesa; publica `/topic/mesas`. Cierra la brecha de RN-03: al pagar un PARA_LLEVAR se publica en `/topic/cocina`.
- HU-21 Cerrar caja: ventas por método, efectivo esperado vs contado, diferencia con observación obligatoria si ≠ 0.
- HU-13 Agregar táper a cuenta de mesa.
- HU-31 Anular cuenta ABIERTA (ADMIN, motivo obligatorio); RN-20. Desbloquea el cierre de caja (RN-11).

**Sprint 5**
- HU-22 Gasto diario (categorías: PESCADO_MARISCOS, POTA, VERDURAS, ABARROTES, BEBIDAS, OTROS).
- HU-23 Gasto fijo mensual (LOCAL, LUZ, AGUA, GAS, OTROS_FIJOS).
- HU-24 Reporte de ventas del día (total, por método, por plato, n.º de pedidos mesa/para llevar).
- HU-25 Ganancia del mes + lista de días con ventas y sin gasto registrado.
- HU-02 Gestionar usuarios (crear, desactivar, cambiar PIN; nunca desactivar al último ADMIN).
- HU-06 Marcar plato agotado/disponible (ADMIN, COCINA).

**Sprint 6**

- HU-11 Estado de las 14 mesas (libre, ocupada, pedido listo).
- HU-12 Anular ítem (ADMIN, motivo obligatorio).
- HU-16 Marcar ENTREGADO + aviso al mozo en `/topic/pedidos-listos`.
- HU-26 Ranking de platos por rango de fechas.

**Backlog (no implementar salvo pedido):** HU-27 pedidos por hora, HU-32 cerrar las sesiones WebSocket del usuario al revocar sus credenciales (issue #37, después del go-live). (HU-20 pago mixto ya implementada.)

## API (`/api/v1`)

| Método | Ruta | Rol |
| --- | --- | --- |
| POST | `/auth/login` | público |
| GET/POST | `/usuarios` · PATCH `/usuarios/{id}` | ADMIN |
| GET | `/productos` | autenticado |
| POST/PUT | `/productos`, `/productos/{id}` | ADMIN |
| PATCH | `/productos/{id}/disponibilidad` | ADMIN, COCINA |
| GET | `/mesas` | MOZO |
| POST | `/pedidos/mesa`, `/pedidos/para-llevar` | MOZO |
| GET | `/cuentas` (`estado`, `tipo`, `conPedidoListo`; paginado, con `pedidosListos`) | MOZO |
| GET | `/cuentas/{id}` (detalle con pedidos, ítems vigentes y total) | MOZO |
| POST | `/cuentas/{id}/pedidos`, `/cuentas/{id}/taper` | MOZO |
| POST | `/cuentas/{id}/anulacion` | ADMIN |
| PATCH | `/cuentas/{id}/mesa` (cambiar cuenta ABIERTA de mesa a otra libre, HU-34) | MOZO |
| DELETE | `/pedidos/{id}/items/{itemId}` | ADMIN |
| GET | `/cocina/cola`, `/cocina/porciones` | COCINA |
| PATCH | `/pedidos/{id}/estado` | COCINA, MOZO |
| POST | `/cajas/apertura` · `/cajas/{id}/cierre` · `/cuentas/{id}/pagos` | ADMIN |
| GET | `/cajas/actual` (caja abierta del día operativo; 404 si no hay) | ADMIN |
| GET/POST | `/gastos` (`mes`, `tipo`, `incluirAnulados`; paginado) · DELETE `/gastos/{id}` (motivo obligatorio, mes actual, HU-33) | ADMIN |
| GET | `/reportes/ventas-dia`, `/reportes/ganancia-mes`, `/reportes/ranking` | ADMIN |
| GET | `/avisos` (`activos=true` por defecto; paginado) | MOZO, COCINA |
| POST | `/avisos` | MOZO |
| PATCH | `/avisos/{id}/estado` | COCINA |
| GET | `/insumos` (solo activos; `incluirInactivos=true` solo ADMIN, otro rol → 403) | autenticado |
| PUT | `/insumos` (lista completa: crea, renombra, reordena, desactiva) | ADMIN |

## WebSocket

Endpoint `/ws`. El handshake HTTP es abierto; el JWT viaja en el header `Authorization` del frame STOMP `CONNECT` y lo valida un `ChannelInterceptor` con el mismo `JwtDecoder` de la API (sin token, inválido o expirado → rechazo). Nunca token en query string.

| Tópico | Puede suscribirse |
| --- | --- |
| `/topic/cocina` | COCINA, ADMIN |
| `/topic/avisos` | COCINA, MOZO, ADMIN |
| `/topic/mesas`, `/topic/pedidos-listos` | MOZO, ADMIN |

- Cualquier otro destino se rechaza.
- Ningún cliente envía `SEND`: solo publica el servidor.
- `SUBSCRIBE` sin `CONNECT` autenticado se rechaza.
- Orígenes permitidos desde `WS_ALLOWED_ORIGINS` (obligatoria, la app no arranca sin ella; nunca `*`). Debe estar configurada en el perfil de los IT.
- Heartbeats de 10 s en ambos sentidos (el broker los negocia en el `CONNECTED`).
- Todo rechazo responde un frame `ERROR` con un código estable en el header `message` (`StompErrorHandler`): `CREDENCIALES_INVALIDAS` (sin token, inválido, expirado o revocado por el claim `ver`: el cliente cierra sesión como con un 401), `SERVICIO_NO_DISPONIBLE` (no se pudo verificar las credenciales, base caída: el cliente reintenta sin cerrar sesión), `ACCESO_DENEGADO` (destino no permitido o `SEND`), `ERROR_STOMP` (otro).

Contrato de mensajes (todos se publican después del commit; un campo nulo se omite):

| Tópico | Mensaje | Cuándo |
| --- | --- | --- |
| `/topic/cocina` | comanda `{pedidoId, cuentaId, mesa \| cliente, creadoEn, items[{detalleId, descripcion, cantidad, nota, sin[]}]}` (sin `tipo`) | Pedido que entra a la cola: de mesa al registrarse; para llevar al pagarse (RN-03). Solo líneas de cocina (RN-06) |
| `/topic/cocina` | `{tipo: "PEDIDO_ANULADO", pedidoId, cuentaId, mesa}` | Un pedido de la cola sale de ella: se anula su cuenta (HU-31) o se queda sin nada que cocinar al anular un ítem (HU-12) |
| `/topic/cocina` | `{tipo: "ITEM_ANULADO", pedidoId, itemId, mesa}` | Se anula un plato de un pedido que sigue en la cola (HU-12): se tacha de la comanda. Excluyente con `PEDIDO_ANULADO` |
| `/topic/cocina` | `{tipo: "PRODUCTO_AGOTADO" \| "PRODUCTO_DISPONIBLE", productoId, nombre, en}` | Cambia la disponibilidad de un plato (HU-06) |
| `/topic/cocina` | `{tipo: "MESA_CAMBIADA", cuentaId, mesaOrigen, mesaDestino, en}` | Cuenta de mesa con pedidos `PENDIENTE` cambia de mesa (HU-34) |
| `/topic/avisos` | `{id, insumoId, insumo, prioridad, estado, creadoEn, preparandoEn, listoEn}` | Aviso nuevo, escalado (RN-19) o que cambia de estado (HU-28, HU-29) |
| `/topic/mesas` | `{tipo: "MESA_ESTADO_CAMBIADO", mesa, estado}` con `estado` = `LIBRE` \| `OCUPADA` \| `PEDIDO_LISTO` (HU-11) | Único evento del tópico (HU-16), solo si el estado cambia: abrir cuenta → OCUPADA; pedido listo → PEDIDO_LISTO; deshacer, entregar o anular el pedido listo → OCUPADA (o sigue PEDIDO_LISTO si hay otro, y entonces no se publica); pagar o anular la cuenta → LIBRE |
| `/topic/pedidos-listos` | `{tipo: "PEDIDO_LISTO" \| "PEDIDO_LISTO_DESHECHO" \| "PEDIDO_ENTREGADO" \| "PEDIDO_ANULADO", pedidoId, cuentaId, mesa \| cliente, en}` | Cocina marca LISTO (HU-15); lo deshace dentro de los 10 s; un mozo lo marca ENTREGADO (HU-16) y las demás pantallas quitan el aviso; ADMIN anula el último ítem de un pedido LISTO (HU-12) y el pedido queda ANULADO, o anula la cuenta (HU-31): un `PEDIDO_ANULADO` por cada pedido LISTO de la cuenta (el pedido sigue LISTO, RN-20); en ambos casos ya no hay nada que llevar |

## Frontend (`web/`)

Corre en red local (laptop servidor + router), por HTTP y sin internet. Mozos en celulares y tablets, caja en tablet (ADMIN), cocina en pantalla fija (COCINA).

### Stack (no se cambia)

Angular 22 (standalone, zoneless, signals, control flow nuevo) · Tailwind CSS 4 (tokens con `@theme`) · TypeScript estricto · `@stomp/stompjs` · Vitest · Playwright + `@axe-core/playwright` · `openapi-typescript` (dev, solo tipos desde `/v3/api-docs`).
Se sirve con Nginx en docker-compose: `/` → build; `/api` y `/ws` → proxy a la API (mismo origen, sin CORS). `WS_ALLOWED_ORIGINS` incluye el origen de la red local (IP fija reservada en el router).

### Comandos

- `cd web && npm ci && npm run lint && npm test && npm run build`
- `npm run e2e:aislado` (recomendado y obligatorio en desarrollo local): levanta un stack Docker descartable (`infra/docker-compose.e2e.yml`, proyecto `cevicheria-e2e`, PostgreSQL en `tmpfs`, puerto `18080`), corre Playwright y siempre destruye contenedores/volúmenes al terminar. **Prohibido correr `npm run e2e` contra la base PostgreSQL local principal** para evitar contaminarla con datos `@e2e.*`.
- `npm run api:types` regenera `src/app/core/api/schema.d.ts` desde la API local.

### Estructura

```
web/src/
├── styles/          tokens.css (@theme), base.css, motion.css
└── app/
    ├── core/        auth/ (store, guards por rol, fin-sesion), http/ (interceptores: jwt, error, reintento-503, idempotencia),
    │                realtime/ (TiempoRealService, contrato-ws, resync), config/ (config.json en runtime), api/ (schema.d.ts generado),
    │                errores/ (code de ProblemDetail → mensaje), tiempo/ (hora del servidor)
    ├── shared/ui/   design system: boton, tarjeta, chip, skeleton, toast, dialogo, hoja-inferior, teclado-numerico, badge-estado
    ├── shared/util/ formato-dinero, espera, haptica, sonido, uuid
    └── features/<area>/<pantalla>/   data-access/ · ui/ (presentacionales) · pages/ (rutas lazy)
        login · mozo · cocina · caja · avisos · admin
```

### Reglas (violación = rechazo)

1. Standalone, `ChangeDetectionStrategy.OnPush`, `inject()`, `input()/output()/model()`, `@if/@for (track)`. Sin NgModules, sin `any`, sin `@angular/animations` (deprecado desde v20.2).
2. Estado con signals (`signal`, `computed`, `linkedSignal`, `httpResource` para GET). RxJS solo en `core/http` y `core/realtime`.
3. El front no calcula dinero ni reglas de negocio: totales, vuelto y estados vienen del backend. El dinero solo se formatea (`Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })`, `tabular-nums`).
4. HTTP: interceptor JWT; 401 → limpiar sesión e ir a `/login`; 403 → toast, sin cerrar sesión; 503 → reintento con backoff (respeta `Retry-After`) sin cerrar sesión; un POST sin Idempotency-Key no se reintenta solo. ProblemDetail → mensaje en español según `code` (tabla en `core/errores`).
5. Idempotency-Key: una por acción del usuario, uuid v4 con `crypto.getRandomValues` (`crypto.randomUUID` no existe en HTTP). Se reusa en los reintentos y se regenera si cambia el cuerpo. Rutas = `RutasIdempotentes` del backend.
6. WebSocket solo vía `StompService`: JWT en el header del `CONNECT` (nunca en la URL), reconexión con backoff, heartbeats de 10 s. Al reconectar, cada pantalla vuelve a cargar su estado (`/mesas`, `/cocina/cola`, `/avisos`) antes de aplicar eventos. Indicador de conexión siempre visible.
7. Hora: sin internet los relojes de las tablets se desfasan. Esperas y "hace X min" se calculan con la hora del servidor (desfase medido con el header `Date` de la API), nunca con `Date.now()` solo.
8. Configuración de operación en runtime, no en el código: el contenedor web genera `/config.json` desde variables de entorno (`COCINA_ESPERA_AMBAR_MIN=10`, `COCINA_ESPERA_ROJO_MIN=20`, `AVISO_LISTO_VISIBLE_SEG=30`, `TIEMPO_REAL_RUTA=/ws`, y los opcionales de precuenta `YAPE_TITULAR`, `YAPE_NUMERO`, `YAPE_QR_RUTA=/qr-yape.png`) y la app lo carga al arrancar. Variables nuevas van a `.env.example`.
9. Colores, radios, sombras, duraciones y z-index solo por token. La paleta por defecto de Tailwind se anula (`--color-*: initial`); el lint prohíbe valores arbitrarios (`bg-[#…]`, `text-[13px]`).
10. Movimiento: CSS + `animate.enter`/`animate.leave`, 150–250 ms, solo `transform`/`opacity`. Con `prefers-reduced-motion` no hay pulsos, parpadeos, destellos ni cascadas; el estado se sigue viendo por color y texto.
11. Accesibilidad AA: targets ≥ 48 px, foco visible, `aria-live` en toasts, comandas y avisos nuevos; el color nunca es la única señal (icono o texto).
12. Mobile-first. Pedido de mesa en máx. 3 toques (mesa → platos → Enviar).
13. Sonido: el navegador no reproduce audio sin un gesto previo; se intenta desbloquear `AudioContext` en el gesto "Entrar" del login y con un listener global único (`pointerdown`/`keydown`, `{ once: true }`) tras recargar. Mientras siga bloqueado, la cabecera muestra un chip compacto "Activar sonido" (y en `/cocina`, "Pantalla completa"). Vibración solo si `navigator.vibrate` existe.
14. Sesión en `localStorage` (sobrevive recargas de tablet y kiosko). CSP estricta en Nginx. Nunca registrar JWT ni PIN; sin `console.log` (lint).
15. Sin recursos de internet: fuentes (Inter) y sonidos van dentro del build. Sin dependencias nuevas sin justificarlas en el PR.

### Design tokens (`styles/tokens.css`)

| Token | Valor | Uso / texto encima |
| --- | --- | --- |
| `primary-50…950` | escala de #0E7490 (700 = #0E7490) | acciones principales; texto blanco |
| `accent-*` | escala de #84CC16 | detalles de marca e íconos de éxito; texto `neutral-900` |
| `accion` / `confirmar` / `anular` / `apagado` | teal #0E7490 / esmeralda #047857 / rojo #DC2626 / gris; en cocina turquesa #22D3EE / esmeralda #34D399 / rojo #F87171 con texto oscuro | botones por rol (primario, cobrar, anular, deshabilitado); `sobre-*` da el texto AA |
| `coral-*` | escala de #F97316 | solo prioridad URGENTE de un aviso de insumo; texto `neutral-900` |
| `neutral-*` | slate | superficies y texto |
| `peligro-*` | rojo (#DC2626) | errores, anular, espera crítica, aviso PENDIENTE; texto blanco |
| `mesa-libre` / `mesa-ocupada` / `mesa-listo` | verde #15803D / ámbar #F59E0B / índigo #4F46E5 + pulso | texto blanco / `neutral-900` / blanco (el verde #16A34A da 3,3:1 con blanco: no llega a AA). "Pedido listo" es índigo para no confundirse con el primario |
| `tinte-*` / `trazo-*` / `tinta-*` | familias exito, atencion, info, peligro, coral, neutro | estados en badges y tarjetas: fondo suave + borde y texto fuertes (AA en claro y cocina), no bloques saturados |
| `fondo` / `superficie` / `borde` / `enlace` | espuma #EEF5F7 / blanco / #DFECF0 / primary-700 | fondo con tinte marino, nada de blanco sobre blanco; sombras `shadow-tarjeta` / `shadow-elevada` teñidas de mar |
| `espera-ok` / `espera-media` / `espera-alta` | verde / ámbar / rojo | cocina, umbrales de `config.json` |
| `aviso-nada` / `aviso-pendiente` / `aviso-preparando` / `aviso-listo` | gris / rojo / ámbar / verde | cuadrícula de insumos |
| `duration-fast` / `-base` / `-slow` | 150 / 200 / 250 ms | easing `cubic-bezier(.2, 0, 0, 1)` |
| `press` | `scale(.97)` | todo elemento tocable |
| Tipografía | Inter local (interfaz); Bricolage Grotesque local (`font-display`: marca, títulos, n.º de mesa); `tabular-nums` en dinero y tiempos | cocina: base 24 px, n.º de mesa ≥ 56 px |

Tema oscuro (`.tema-cocina`, en `<html>` vía `TemaService`) redefine superficies (marino #0B1220 → #111B2E, bordes blancos al 8 %), tintes translúcidos (~15 %) con borde vivo, botones luminosos y un brillo (`shadow-brillo-*`) en pedido listo, urgente y el botón principal, con los mismos nombres de token. Iconos: `@lucide/angular` (local, tree-shaking por icono).

### Tiempo real (F-06)

`core/realtime/`: `TiempoRealService` es el único dueño del socket; `contrato-ws.ts` tiene los tipos y validadores de los mensajes (el WebSocket no está en OpenAPI) y `TOPICOS_POR_ROL`.

- Se conecta automáticamente al entrar autenticado a cualquier panel (`/mozo`, `/caja`, `/cocina`, `/admin`), tanto tras el login como al recargar con sesión persistida; nunca en `/login`. El audio se desbloquea aparte (`SonidoService`).
- URL del mismo origen con la ruta `tiempoRealRuta` de `/config.json` (`TIEMPO_REAL_RUTA`, por defecto `/ws`); JWT en el `CONNECT`.
- Tópicos = los que el backend permite al rol: COCINA `/topic/cocina`, `/topic/avisos`; MOZO `/topic/mesas`, `/topic/pedidos-listos`, `/topic/avisos`; ADMIN los cuatro. Suscribirse a uno no permitido hace que el servidor cierre el socket.
- Reconexión propia (la de stompjs va apagada): backoff exponencial 1 s → 30 s con jitter ±20 %, vuelve a 1 s al conectar; al volver la red (`online`) reintenta en seguida.
- Estado `conectado` / `reconectando` / `desconectado` (+ `inactivo` sin turno) en el indicador de la cabecera. `SERVICIO_NO_DISPONIBLE` → "Sin conexión" y sigue reintentando, sin cerrar sesión; `CREDENCIALES_INVALIDAS` → `FinSesion` (el mismo flujo que un 401 de REST).
- **REST es la fuente de verdad.** Cada `CONNECT` aceptado (el primero y cada reconexión) dispara `alResincronizar` / sube `resincronizaciones()`: cada pantalla recarga por REST antes de aplicar eventos. Un evento solo dice "algo cambió"; nunca se arma estado solo con eventos.
- Las pantallas usan `escuchar(topico, fn)` (mensajes ya validados) y sueltan el oyente al destruirse. Un mensaje que no calza con el contrato se descarta con un warn (`core/registro`), sin romper la pantalla.
- Logout o cambio de usuario: se cierra el socket y el turno termina.
- El layout anuncia en una región `aria-live` lo último que llegó ("Mesa 3: ocupada").

### Avisos de insumo (cuadrícula)

Un solo componente (`features/avisos`) con dos modos: **pedir** (Caja y Mozo) y **atender** (Cocina, siempre visible junto a la cola). Estado de cada insumo activo, desde `GET /avisos` + `/topic/avisos`:

| Estado | Botón |
| --- | --- |
| Sin aviso | gris |
| PENDIENTE | rojo; si es URGENTE, parpadea y lleva chip coral "URGENTE" |
| PREPARANDO | ámbar (chip coral si es URGENTE, sin parpadeo) |
| LISTO | verde durante `AVISO_LISTO_VISIBLE_SEG` desde `listoEn` (hora del servidor), luego gris en todas las pantallas. Solo visual: el aviso queda LISTO en la base |

- Pedir: gris o verde → `POST /avisos` NORMAL; rojo NORMAL → `POST` URGENTE (escala, RN-19); rojo URGENTE → toast "Ya está como urgente", sin llamada; ámbar → toast "Cocina ya lo está preparando", sin llamada.
- Atender: rojo → `PATCH` PREPARANDO; ámbar → `PATCH` LISTO; gris o verde → nada.
- Cocina suena al llegar un aviso nuevo o escalado; el URGENTE con un sonido más fuerte.
- El botón muestra el estado en texto, se bloquea mientras espera respuesta y confirma con press + vibración.

### Historias de frontend (orden obligatorio)

`B-XX` = historia de backend (DoD del backend), justo antes de la F-HU que la usa. ⏸ = detente para revisión.

**F1 Base**: F-01 proyecto Angular, tokens, lint, Vitest, Playwright, openapi-typescript · F-02 Nginx + Dockerfile + compose + `config.json` · F-03 design system (`shared/ui`) · F-04 núcleo HTTP, auth, guards, layouts por rol ⏸ · F-05 login con teclado de PIN · F-06 tiempo real (STOMP, reconexión, resync, hora del servidor) ⏸.

**F2 Mozo**: F-07 mapa de 14 mesas · F-08 pedido de mesa en 3 toques (HU-07/09) · B-01 `GET /cuentas/{id}` (detalle con ítems y total) · F-09 ver cuenta, agregar ítems y táper (HU-10/13) · F-10 para llevar (HU-08) · B-02 `GET /cuentas?estado=&tipo=` paginado · F-11 pedidos listos y ENTREGADO (HU-16).

**F3 Cocina y avisos**: F-13 kiosko con la cola, LISTO con deshacer 10 s, anulados (HU-14/15) ⏸ · B-04 `GET /avisos?activos=true` (MOZO, COCINA) y MOZO en `/topic/avisos` (actualiza la tabla de WebSocket) · B-05 migración de insumos · F-12 cuadrícula de insumos en modo pedir, en Caja y Mozo (HU-28) · F-14 cuadrícula en modo atender junto a la cola, porciones y agotado (HU-29, HU-17, HU-06).

**F4 Caja**: B-03 `GET /cajas/actual` (200 o 404) · F-15 estado y apertura de caja (HU-18) · F-16 cobrar mesa y para llevar (HU-19) ⏸ · F-17 cerrar caja con arqueo y `CUENTAS_ABIERTAS` (HU-21) ⏸ · F-18 anular cuenta e ítem (HU-31, HU-12).

**F5 Go-live (25-dic)**: F-21 usuarios (HU-02) · F-24 e2e del día completo, accesibilidad y carga de un domingo en el kiosko.

**Después del go-live si no llegan**: F-19 carta · F-20 insumos (reordenar, desactivar) · F-22 gastos · F-23 reportes.

B-05: nueva migración que deja activos, en este orden, Ceviche, Jugo de ceviche, Pescado de ceviche, Cancha, Camote, Chicharrón, Cebolla, Fideos, Arroz con mariscos. No borra filas (los avisos referencian `insumo` por FK): desactiva (`activo = false`) los que no están, crea los que faltan y reactiva o reordena los que ya existen (comparando sin mayúsculas, como V7).

### Definition of Done (frontend)

- [ ] Criterios de aceptación cubiertos por pruebas de componente (Vitest + TestBed): éxito, cargando (skeleton), vacío y error por `code`.
- [ ] Servicios e interceptores probados con `HttpTestingController`; tiempo real con un `StompService` falso.
- [ ] e2e Playwright del flujo de la HU (390×844 mozo, 1024×768 caja, 1920×1080 cocina) + axe sin violaciones serias ni críticas.
- [ ] Revisado con `prefers-reduced-motion` y probado en un celular real por la red local.
- [ ] `npm run lint`, `npm test` y `npm run build` en verde (bundle inicial ≤ 250 kB gzip).
- [ ] Un commit por HU: `feat(web-<area>): <qué> [F-XX]`.

## Flujo Git

- Una rama por HU desde `origin/main` actualizado: `feature/HU-XX-descripcion` (frontend: `feature/F-XX-descripcion`). Nunca ramas apiladas.
- Si el PR anterior no está mergeado, detente y avisa; no empieces la siguiente HU encima.
- `./mvnw verify` completo (con IT) en local antes de abrir el PR; en frontend, `lint`, `test`, `build` y `e2e`.
- PR con `gh pr create --base main`; la descripción enlaza la HU e indica archivos clave a revisar, RN implementadas y cómo probarlo en Swagger.
- Nunca hagas merge: lo hace el usuario.
- Brechas conocidas: se registran en `docs/decisiones.md` + test `@Disabled` con motivo y HU de cierre.

## Prohibido

- Editar migraciones que ya están en `main`, desactivar o debilitar pruebas para que pasen, `@Disabled` sin motivo escrito.
- Subir secretos. Variables nuevas van a `.env.example` con valor de ejemplo.
- Implementar delivery, facturación SUNAT o integración con Yape.
- En `web/`: colores sueltos o valores arbitrarios de Tailwind, `@angular/animations`, recursos de internet (CDN, fuentes remotas), calcular dinero en el front, token en la URL.