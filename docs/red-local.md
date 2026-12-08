# Despliegue en la red local del local

El sistema corre en una laptop (servidor) conectada al router del local. Los celulares, las tablets y la pantalla de cocina abren `http://<IP-de-la-laptop>` por Wi-Fi. No hace falta internet para operar; solo para instalar o actualizar.

```
celulares / tablets / pantalla de cocina ──Wi-Fi──> router ──> laptop
                                                                 └─ docker compose
                                                                     ├─ web  (Nginx :80)  ← único puerto abierto a la red
                                                                     │     ├─ /       → app Angular
                                                                     │     ├─ /api/   → api:8080
                                                                     │     └─ /ws     → api:8080 (WebSocket)
                                                                     ├─ api  (Spring Boot, solo 127.0.0.1:8080)
                                                                     └─ db   (PostgreSQL, solo 127.0.0.1)
```

## 1. IP fija para la laptop

Si la IP de la laptop cambia, los equipos dejan de encontrarla y el WebSocket se rechaza (el origen ya no coincide).

1. En la laptop: `ipconfig` → anota la "Dirección IPv4" y la "Dirección física" (MAC) del adaptador Wi-Fi o Ethernet.
2. En el panel del router (normalmente `http://192.168.0.1` o `http://192.168.1.1`): DHCP → **Reserva de dirección** → asocia esa MAC con una IP fija, por ejemplo `192.168.1.50`.
3. Reinicia la conexión de la laptop y confirma con `ipconfig` que tiene esa IP.

## 2. Variables (`.env`)

```dotenv
WS_ALLOWED_ORIGINS=http://192.168.1.50       # la IP fija, sin puerto si WEB_PORT=80
WEB_PORT=80
COCINA_ESPERA_AMBAR_MIN=10                   # umbrales de espera de cocina (ámbar < rojo)
COCINA_ESPERA_ROJO_MIN=20
AVISO_LISTO_VISIBLE_SEG=30                   # segundos en verde de un aviso de insumo LISTO
```

Si un umbral no es válido (no es entero, o ámbar ≥ rojo), el contenedor `web` no arranca y el motivo sale en `docker compose logs web`.

## 3. Firewall de Windows

Permite que la red local llegue al puerto 80 (PowerShell **como administrador**, una sola vez):

```powershell
New-NetFirewallRule -DisplayName "Cevicheria Lourdes (HTTP red local)" -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow -Profile Private
```

La red Wi-Fi del local debe estar marcada como **Privada** en Windows (Configuración → Red e Internet → propiedades de la red).

## 4. Arrancar

```bash
cd infra
docker compose --env-file ../.env --profile full up -d --build
docker compose --env-file ../.env --profile full ps        # db, api y web en "running"
```

Los contenedores tienen `restart: unless-stopped`: vuelven solos después de reiniciar la laptop, siempre que Docker Desktop esté configurado para iniciar con Windows (Settings → General → "Start Docker Desktop when you sign in").

En las opciones de energía, la laptop **no debe suspenderse** con la tapa cerrada ni por inactividad mientras atiende el local.

## 5. Verificar desde un celular

1. Conecta el celular al Wi-Fi del local.
2. Abre `http://192.168.1.50`: debe cargar la app.
3. Desde la laptop: `curl http://192.168.1.50/api/v1/productos` debe responder `401` (la API responde por Nginx).

Si no carga: revisa que la IP siga siendo la reservada, que la regla de firewall exista y que `docker compose ps` muestre `web` en marcha.

## Qué queda expuesto

- Solo el puerto `WEB_PORT` de Nginx. La API y PostgreSQL escuchan en `127.0.0.1` de la laptop.
- Nginx solo enruta `/api/` y `/ws` a la API: `actuator` y Swagger no son accesibles desde la red (además, el perfil `prod` desactiva Swagger).
- Si la API está caída o reiniciando, Nginx responde `503 SERVICIO_NO_DISPONIBLE` con `Retry-After: 5`, igual que la API cuando cae la base: el front reintenta sin cerrar la sesión.
- Por ser HTTP (no HTTPS), el navegador no ofrece `crypto.randomUUID`, Wake Lock ni instalación como PWA. El frontend ya lo contempla (ver `docs/decisiones.md`).
