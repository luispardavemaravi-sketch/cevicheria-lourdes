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

if [ "$COCINA_ESPERA_AMBAR_MIN" -ge "$COCINA_ESPERA_ROJO_MIN" ]; then
  echo "config.json: COCINA_ESPERA_AMBAR_MIN ($COCINA_ESPERA_AMBAR_MIN) debe ser menor que COCINA_ESPERA_ROJO_MIN ($COCINA_ESPERA_ROJO_MIN)" >&2
  exit 1
fi

mkdir -p "$(dirname "$DESTINO")"
cat > "$DESTINO" <<EOF
{
  "cocinaEsperaAmbarMin": $COCINA_ESPERA_AMBAR_MIN,
  "cocinaEsperaRojoMin": $COCINA_ESPERA_ROJO_MIN,
  "avisoListoVisibleSeg": $AVISO_LISTO_VISIBLE_SEG
}
EOF
echo "config.json: ambar ${COCINA_ESPERA_AMBAR_MIN} min, rojo ${COCINA_ESPERA_ROJO_MIN} min, aviso listo ${AVISO_LISTO_VISIBLE_SEG} s"
