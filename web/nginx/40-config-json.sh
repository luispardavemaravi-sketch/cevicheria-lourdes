#!/bin/sh
# Genera /config.json desde variables de entorno al arrancar el contenedor (CLAUDE.md, regla 8 del frontend).
# Si un valor no es valido, el contenedor no arranca: mejor un error visible que una cocina con umbrales absurdos.
set -eu

DESTINO=/tmp/config/config.json

entero_positivo() {
  nombre="$1"
  valor="$2"
  case "$valor" in
    '' | *[!0-9]* | 0*)
      echo "config.json: $nombre debe ser un entero positivo sin ceros a la izquierda (valor: '$valor')" >&2
      exit 1
      ;;
  esac
}

entero_positivo COCINA_ESPERA_AMBAR_MIN "$COCINA_ESPERA_AMBAR_MIN"
entero_positivo COCINA_ESPERA_ROJO_MIN "$COCINA_ESPERA_ROJO_MIN"
entero_positivo AVISO_LISTO_VISIBLE_SEG "$AVISO_LISTO_VISIBLE_SEG"

# Ruta del STOMP en el mismo origen (el proxy de /ws de default.conf.template). Solo ruta: sin host ni query.
TIEMPO_REAL_RUTA="${TIEMPO_REAL_RUTA:-/ws}"
case "$TIEMPO_REAL_RUTA" in
  /*) ;;
  *)
    echo "config.json: TIEMPO_REAL_RUTA debe ser una ruta que empiece con / (valor: '$TIEMPO_REAL_RUTA')" >&2
    exit 1
    ;;
esac
case "$TIEMPO_REAL_RUTA" in
  *[!A-Za-z0-9/_-]*)
    echo "config.json: TIEMPO_REAL_RUTA solo admite letras, numeros, /, _ y - (valor: '$TIEMPO_REAL_RUTA')" >&2
    exit 1
    ;;
esac

if [ "$COCINA_ESPERA_AMBAR_MIN" -ge "$COCINA_ESPERA_ROJO_MIN" ]; then
  echo "config.json: COCINA_ESPERA_AMBAR_MIN ($COCINA_ESPERA_AMBAR_MIN) debe ser menor que COCINA_ESPERA_ROJO_MIN ($COCINA_ESPERA_ROJO_MIN)" >&2
  exit 1
fi

# Datos opcionales de Yape para precuenta/constancia (nunca datos personales en Git).
YAPE_QR_RUTA="${YAPE_QR_RUTA:-/qr-yape.png}"
case "$YAPE_QR_RUTA" in
  /*) ;;
  *)
    echo "config.json: YAPE_QR_RUTA debe ser una ruta que empiece con / (valor: '$YAPE_QR_RUTA')" >&2
    exit 1
    ;;
esac
case "$YAPE_QR_RUTA" in
  *..* | *[!A-Za-z0-9/_.-]*)
    echo "config.json: YAPE_QR_RUTA solo admite letras, numeros, /, _, - y . sin '..' (valor: '$YAPE_QR_RUTA')" >&2
    exit 1
    ;;
esac

escapar_json() {
  printf '%s' "$1" | tr -d '\r\n' | sed 's/\\/\\\\/g; s/"/\\"/g'
}

YAPE_TITULAR_JSON="$(escapar_json "${YAPE_TITULAR:-}")"
YAPE_NUMERO_JSON="$(escapar_json "${YAPE_NUMERO:-}")"

mkdir -p "$(dirname "$DESTINO")"
cat > "$DESTINO" <<EOF
{
  "cocinaEsperaAmbarMin": $COCINA_ESPERA_AMBAR_MIN,
  "cocinaEsperaRojoMin": $COCINA_ESPERA_ROJO_MIN,
  "avisoListoVisibleSeg": $AVISO_LISTO_VISIBLE_SEG,
  "tiempoRealRuta": "$TIEMPO_REAL_RUTA",
  "yapeTitular": "$YAPE_TITULAR_JSON",
  "yapeNumero": "$YAPE_NUMERO_JSON",
  "yapeQrRuta": "$YAPE_QR_RUTA"
}
EOF
echo "config.json: ambar ${COCINA_ESPERA_AMBAR_MIN} min, rojo ${COCINA_ESPERA_ROJO_MIN} min, aviso listo ${AVISO_LISTO_VISIBLE_SEG} s, tiempo real ${TIEMPO_REAL_RUTA}, qr ${YAPE_QR_RUTA}"
