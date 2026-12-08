# Cevichería Lourdes — Sistema de Pedidos y Caja

Pedidos de mesa y para llevar, pantalla de cocina en tiempo real, avisos de insumos, caja y reportes para una cevichería de 14 mesas en Lima. Funciona en la red local del local (una laptop como servidor + el router), sin depender de internet.

| Carpeta | Contenido | Estado |
| --- | --- | --- |
| `api/` | Backend Java 21 + Spring Boot 3.5, arquitectura hexagonal, PostgreSQL 17, Flyway, WebSocket (STOMP) | Sprints 1–6 cerrados |
| `web/` | Frontend Angular 22 + Tailwind CSS 4: mozo (celular), caja (tablet), cocina (pantalla fija) | En construcción (F-01…F-24), go-live 25-dic |
| `infra/` | Docker Compose para desarrollo y despliegue | |
| `docs/` | Requisitos, diseño y [decisiones](docs/decisiones.md) | |

La especificación completa (reglas de negocio, API, WebSocket, reglas del frontend y orden de las historias) está en [`CLAUDE.md`](CLAUDE.md).

## Requisitos

- Java 21 y Docker Desktop (Maven viene con el wrapper `./mvnw`).
- Node.js 24 y npm 11 para el frontend.

## Primer arranque

```bash
cp .env.example .env                                    # y cambia DB_PASSWORD, JWT_SECRET y ADMIN_PIN
cd infra && docker compose --env-file ../.env up -d db  # PostgreSQL 17 (o usa uno local y ajusta DB_URL)
cd ../api
set -a && source <(tr -d '\r' < ../.env) && set +a      # carga las variables (tr quita los CRLF de Windows)
./mvnw spring-boot:run                                  # Flyway crea el esquema al arrancar
```

En PowerShell: `Get-Content ..\.env | ForEach-Object { $k,$v = $_ -split '=',2; if ($k -and $k -notmatch '^#') { Set-Item "env:$k" $v.Trim() } }`

`WS_ALLOWED_ORIGINS` es obligatoria: sin ella la API no arranca. En desarrollo vale `http://localhost:4200`.

- Health: http://localhost:8080/actuator/health
- Swagger: http://localhost:8080/swagger-ui.html

Frontend, con la API ya corriendo:

```bash
cd web
npm ci
npm start            # http://localhost:4200, con proxy de /api y /ws a la API (sin CORS)
```

## Stack completo (como en el local)

```bash
cd infra && docker compose --env-file ../.env --profile full up -d --build   # db + api + web (Nginx en :80)
```

Abre `http://localhost` en la laptop o `http://<IP-de-la-laptop>` desde un celular del mismo Wi-Fi. La puesta en marcha en el local (IP fija, firewall, arranque automático) está en [`docs/red-local.md`](docs/red-local.md).

## Pruebas

```bash
cd api && ./mvnw verify          # unitarias + integración con Testcontainers (Docker abierto) + JaCoCo

cd web
npm run lint                     # ESLint + reglas de tokens (sin colores sueltos ni @angular/animations)
npm test                         # componentes y servicios (Vitest)
npm run build                    # build + control del bundle inicial (<= 250 kB gzip)
npm run e2e                      # Playwright + axe en celular, tablet y pantalla de cocina
E2E_BASE_URL=http://localhost npm run e2e   # lo mismo contra el stack de docker compose
npm run api:types                # regenera los tipos TypeScript desde /v3/api-docs
```

## Convenciones

- Una rama y un PR por historia, desde `origin/main`: `feature/HU-07-pedido-mesa` (backend) o `feature/F-08-pedido-mesa` (frontend). Nada entra a `main` sin PR y CI en verde.
- Commits: `feat(pedidos): crear pedido de mesa [HU-07]`, `feat(web-mozo): tomar pedido en 3 toques [F-08]` (Conventional Commits).
- Backend: `domain` no importa Spring ni JPA (lo verifica `ArchitectureTest`). Errores siempre como ProblemDetail con `code` estable.
- Frontend: colores, tiempos y tamaños solo con los tokens de `web/src/styles/tokens.css`. El front no calcula dinero: totales y vuelto vienen del backend.
