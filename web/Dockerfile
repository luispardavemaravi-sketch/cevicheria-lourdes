# ---- Etapa 1: build de Angular (incluye el control del bundle en gzip) ----
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- Etapa 2: Nginx sin privilegios (escucha en 8080, usuario nginx) ----
# Sirve el build y hace de proxy de /api y /ws hacia la API: mismo origen, sin CORS.
FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY --from=build /app/dist/cevicheria-web/browser /usr/share/nginx/html
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY nginx/seguridad.conf /etc/nginx/seguridad.conf
COPY --chmod=755 nginx/40-config-json.sh /docker-entrypoint.d/40-config-json.sh

# Configuracion de operacion (CLAUDE.md, regla 8 del frontend). El script valida y genera /config.json al arrancar.
ENV API_UPSTREAM=api:8080 \
    COCINA_ESPERA_AMBAR_MIN=10 \
    COCINA_ESPERA_ROJO_MIN=20 \
    AVISO_LISTO_VISIBLE_SEG=30 \
    YAPE_TITULAR="" \
    YAPE_NUMERO="" \
    YAPE_QR_RUTA=/qr-yape.png
EXPOSE 8080
