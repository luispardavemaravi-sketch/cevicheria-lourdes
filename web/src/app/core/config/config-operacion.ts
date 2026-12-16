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
  /** Ruta del endpoint STOMP en el mismo origen (Nginx hace de proxy). El host sale de la pagina, nunca del codigo. */
  readonly tiempoRealRuta: string;
  /** Titular opcional de Yape para mostrar bajo el QR en precuenta/constancia. */
  readonly yapeTitular: string;
  /** Numero opcional de Yape para dictar o confirmar al cliente. */
  readonly yapeNumero: string;
  /** Ruta local del mismo origen de la imagen QR de Yape (sin host ni query string). */
  readonly yapeQrRuta: string;
}

/** Valores acordados (10/20 min, 30 s). Se usan si /config.json falta o no es valido. */
export const CONFIG_POR_DEFECTO: ConfigOperacion = {
  cocinaEsperaAmbarMin: 10,
  cocinaEsperaRojoMin: 20,
  avisoListoVisibleSeg: 30,
  tiempoRealRuta: '/ws',
  yapeTitular: '',
  yapeNumero: '',
  yapeQrRuta: '/qr-yape.png',
};

/** Ruta absoluta del mismo origen: sin esquema, host ni query string (el JWT nunca va en la URL). */
function esRutaLocal(valor: unknown): valor is string {
  return typeof valor === 'string' && /^\/[A-Za-z0-9/_-]*$/.test(valor);
}

/** Ruta de archivo del mismo origen (admite punto de extension, sin host, query ni '..'). */
function esRutaArchivoLocal(valor: unknown): valor is string {
  return (
    typeof valor === 'string' && /^\/[A-Za-z0-9/_.-]+$/.test(valor) && !valor.includes('..')
  );
}

function enteroPositivo(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor > 0;
}

/** Devuelve la configuracion si el JSON es valido y coherente; si no, null. Campos nuevos son opcionales. */
export function validarConfig(json: unknown): ConfigOperacion | null {
  if (typeof json !== 'object' || json === null) {
    return null;
  }
  const {
    cocinaEsperaAmbarMin,
    cocinaEsperaRojoMin,
    avisoListoVisibleSeg,
    tiempoRealRuta = CONFIG_POR_DEFECTO.tiempoRealRuta,
    yapeTitular = CONFIG_POR_DEFECTO.yapeTitular,
    yapeNumero = CONFIG_POR_DEFECTO.yapeNumero,
    yapeQrRuta = CONFIG_POR_DEFECTO.yapeQrRuta,
  } = json as Record<string, unknown>;
  if (
    !enteroPositivo(cocinaEsperaAmbarMin) ||
    !enteroPositivo(cocinaEsperaRojoMin) ||
    !enteroPositivo(avisoListoVisibleSeg) ||
    !esRutaLocal(tiempoRealRuta) ||
    typeof yapeTitular !== 'string' ||
    typeof yapeNumero !== 'string' ||
    !esRutaArchivoLocal(yapeQrRuta) ||
    cocinaEsperaAmbarMin >= cocinaEsperaRojoMin
  ) {
    return null;
  }
  return {
    cocinaEsperaAmbarMin,
    cocinaEsperaRojoMin,
    avisoListoVisibleSeg,
    tiempoRealRuta,
    yapeTitular: yapeTitular.trim(),
    yapeNumero: yapeNumero.trim(),
    yapeQrRuta,
  };
}
