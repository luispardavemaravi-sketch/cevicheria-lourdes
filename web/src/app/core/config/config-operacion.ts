/**
 * Configuracion de operacion (CLAUDE.md, regla 8 del frontend). Llega en /config.json, que el contenedor web genera
 * desde variables de entorno; en desarrollo sale de public/config.json.
 */
export interface ConfigOperacion {
  /** Minutos de espera desde los que una comanda pasa de verde a ambar. */
  readonly cocinaEsperaAmbarMin: number;
  /** Minutos de espera desde los que una comanda pasa a rojo. Siempre mayor que el ambar. */
  readonly cocinaEsperaRojoMin: number;
  /** Segundos que un aviso LISTO se ve en verde antes de volver a gris (solo visual). */
  readonly avisoListoVisibleSeg: number;
}

/** Valores acordados (10/20 min, 30 s). Se usan si /config.json falta o no es valido. */
export const CONFIG_POR_DEFECTO: ConfigOperacion = {
  cocinaEsperaAmbarMin: 10,
  cocinaEsperaRojoMin: 20,
  avisoListoVisibleSeg: 30,
};

function enteroPositivo(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor > 0;
}

/** Devuelve la configuracion si el JSON es valido y coherente; si no, null. */
export function validarConfig(json: unknown): ConfigOperacion | null {
  if (typeof json !== 'object' || json === null) {
    return null;
  }
  const { cocinaEsperaAmbarMin, cocinaEsperaRojoMin, avisoListoVisibleSeg } = json as Record<
    string,
    unknown
  >;
  if (
    !enteroPositivo(cocinaEsperaAmbarMin) ||
    !enteroPositivo(cocinaEsperaRojoMin) ||
    !enteroPositivo(avisoListoVisibleSeg) ||
    cocinaEsperaAmbarMin >= cocinaEsperaRojoMin
  ) {
    return null;
  }
  return { cocinaEsperaAmbarMin, cocinaEsperaRojoMin, avisoListoVisibleSeg };
}
