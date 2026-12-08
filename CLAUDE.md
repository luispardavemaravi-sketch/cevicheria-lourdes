# CLAUDE.md — Cevichería Lourdes · Sistema de Pedidos y Caja

Lee este archivo completo antes de escribir código. Es la especificación y la ley del proyecto.

## Contexto

Cevichería de 14 mesas en Lima. Atiende 7:30–15:00. Lunes a viernes trabajan 2 personas; sábado y domingo, 5 (100–200 pedidos el domingo).
La cocina está en el 2.º piso: pedidos y avisos le llegan por pantalla (WebSocket). Se cobra al final en mesa; para llevar se cobra ANTES de cocinar.
Pagos: efectivo y Yape (sin integración por API). Moneda: soles (PEN).

## Stack (no se cambia)

Java 21 · Spring Boot 3.5.x · Spring Web, Validation, Security, Data JPA, WebSocket (STOMP) · PostgreSQL 17 · Flyway · MapStruct · springdoc-openapi · JUnit 5, Mockito, AssertJ, Testcontainers, ArchUnit · Maven wrapper (`./mvnw`) · Docker.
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

**Backlog (no implementar salvo pedido):** HU-20 pago mixto, HU-27 pedidos por hora, HU-32 cerrar las sesiones WebSocket del usuario al revocar sus credenciales (issue #37, después del go-live).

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
| POST | `/cuentas/{id}/pedidos`, `/cuentas/{id}/taper` | MOZO |
| POST | `/cuentas/{id}/anulacion` | ADMIN |
| DELETE | `/pedidos/{id}/items/{itemId}` | ADMIN |
| GET | `/cocina/cola`, `/cocina/porciones` | COCINA |
| PATCH | `/pedidos/{id}/estado` | COCINA, MOZO |
| POST | `/cajas/apertura` · `/cajas/{id}/cierre` · `/cuentas/{id}/pagos` | ADMIN |
| POST | `/gastos` | ADMIN |
| GET | `/reportes/ventas-dia`, `/reportes/ganancia-mes`, `/reportes/ranking` | ADMIN |
| POST | `/avisos` | MOZO |
| PATCH | `/avisos/{id}/estado` | COCINA |
| GET | `/insumos` (solo activos; `incluirInactivos=true` solo ADMIN, otro rol → 403) | autenticado |
| PUT | `/insumos` (lista completa: crea, renombra, reordena, desactiva) | ADMIN |

## WebSocket

Endpoint `/ws`. El handshake HTTP es abierto; el JWT viaja en el header `Authorization` del frame STOMP `CONNECT` y lo valida un `ChannelInterceptor` con el mismo `JwtDecoder` de la API (sin token, inválido o expirado → rechazo). Nunca token en query string.

| Tópico | Puede suscribirse |
| --- | --- |
| `/topic/cocina`, `/topic/avisos` | COCINA, ADMIN |
| `/topic/mesas`, `/topic/pedidos-listos` | MOZO, ADMIN |

- Cualquier otro destino se rechaza.
- Ningún cliente envía `SEND`: solo publica el servidor.
- `SUBSCRIBE` sin `CONNECT` autenticado se rechaza.
- Orígenes permitidos desde `WS_ALLOWED_ORIGINS` (obligatoria, la app no arranca sin ella; nunca `*`). Debe estar configurada en el perfil de los IT.

Contrato de mensajes (todos se publican después del commit; un campo nulo se omite):

| Tópico | Mensaje | Cuándo |
| --- | --- | --- |
| `/topic/cocina` | comanda `{pedidoId, cuentaId, mesa \| cliente, creadoEn, items[{detalleId, descripcion, cantidad, nota, sin[]}]}` (sin `tipo`) | Pedido que entra a la cola: de mesa al registrarse; para llevar al pagarse (RN-03). Solo líneas de cocina (RN-06) |
| `/topic/cocina` | `{tipo: "PEDIDO_ANULADO", pedidoId, cuentaId, mesa}` | Un pedido de la cola sale de ella: se anula su cuenta (HU-31) o se queda sin nada que cocinar al anular un ítem (HU-12) |
| `/topic/cocina` | `{tipo: "ITEM_ANULADO", pedidoId, itemId, mesa}` | Se anula un plato de un pedido que sigue en la cola (HU-12): se tacha de la comanda. Excluyente con `PEDIDO_ANULADO` |
| `/topic/cocina` | `{tipo: "PRODUCTO_AGOTADO" \| "PRODUCTO_DISPONIBLE", productoId, nombre, en}` | Cambia la disponibilidad de un plato (HU-06) |
| `/topic/avisos` | `{id, insumoId, insumo, prioridad, estado, creadoEn, preparandoEn, listoEn}` | Aviso nuevo, escalado (RN-19) o que cambia de estado (HU-28, HU-29) |
| `/topic/mesas` | `{tipo: "MESA_ESTADO_CAMBIADO", mesa, estado}` con `estado` = `LIBRE` \| `OCUPADA` \| `PEDIDO_LISTO` (HU-11) | Único evento del tópico (HU-16), solo si el estado cambia: abrir cuenta → OCUPADA; pedido listo → PEDIDO_LISTO; deshacer, entregar o anular el pedido listo → OCUPADA (o sigue PEDIDO_LISTO si hay otro, y entonces no se publica); pagar o anular la cuenta → LIBRE |
| `/topic/pedidos-listos` | `{tipo: "PEDIDO_LISTO" \| "PEDIDO_LISTO_DESHECHO" \| "PEDIDO_ENTREGADO" \| "PEDIDO_ANULADO", pedidoId, cuentaId, mesa \| cliente, en}` | Cocina marca LISTO (HU-15); lo deshace dentro de los 10 s; un mozo lo marca ENTREGADO (HU-16) y las demás pantallas quitan el aviso; ADMIN anula el último ítem de un pedido LISTO (HU-12) y el pedido queda ANULADO, o anula la cuenta (HU-31): un `PEDIDO_ANULADO` por cada pedido LISTO de la cuenta (el pedido sigue LISTO, RN-20); en ambos casos ya no hay nada que llevar |

## Flujo Git

- Una rama por HU desde `origin/main` actualizado: `feature/HU-XX-descripcion`. Nunca ramas apiladas.
- Si el PR anterior no está mergeado, detente y avisa; no empieces la siguiente HU encima.
- `./mvnw verify` completo (con IT) en local antes de abrir el PR.
- PR con `gh pr create --base main`; la descripción enlaza la HU e indica archivos clave a revisar, RN implementadas y cómo probarlo en Swagger.
- Nunca hagas merge: lo hace el usuario.
- Brechas conocidas: se registran en `docs/decisiones.md` + test `@Disabled` con motivo y HU de cierre.

## Prohibido

- Editar migraciones que ya están en `main`, desactivar o debilitar pruebas para que pasen, `@Disabled` sin motivo escrito.
- Subir secretos. Variables nuevas van a `.env.example` con valor de ejemplo.
- Implementar frontend, delivery, facturación SUNAT o integración con Yape.