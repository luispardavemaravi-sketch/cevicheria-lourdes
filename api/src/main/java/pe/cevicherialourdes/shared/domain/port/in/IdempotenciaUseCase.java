package pe.cevicherialourdes.shared.domain.port.in;

import java.util.UUID;

import pe.cevicherialourdes.shared.domain.model.RespuestaHttp;

/** Issue #14: Idempotency-Key en los POST que crean pedidos o cobran. */
public interface IdempotenciaUseCase {

    /**
     * Ejecuta la operacion y guarda su respuesta en UNA transaccion, a la que se une el caso de uso protegido:
     * o se confirman las dos cosas o ninguna. Nunca queda "operacion confirmada + clave sin respuesta".
     * <ul>
     *   <li>Clave nueva: ejecuta. 2xx: guarda la respuesta. Otro status: revierte todo y lanza
     *       {@link RespuestaSinExito} con esa respuesta.</li>
     *   <li>Clave ya confirmada con la misma huella: devuelve la respuesta guardada sin ejecutar.</li>
     *   <li>Clave en uso por otra solicitud que no termina: espera a que termine (bloqueo de fila).</li>
     * </ul>
     *
     * @throws pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException 422 IDEMPOTENCY_KEY_REUTILIZADA
     */
    Ejecucion ejecutar(UUID clave, String huella, Operacion operacion);

    /** Borra las vencidas (24 h). @return cuantas */
    int purgarVencidas();

    @FunctionalInterface
    interface Operacion {
        RespuestaHttp ejecutar();
    }

    /** @param repetida true si no se ejecuto: es la respuesta guardada de la primera vez */
    record Ejecucion(RespuestaHttp respuesta, boolean repetida) {
    }

    /** La operacion no termino en 2xx: se revirtio todo (incluida la clave) para poder reintentar con ella. */
    final class RespuestaSinExito extends RuntimeException {

        private final transient RespuestaHttp respuesta;

        public RespuestaSinExito(RespuestaHttp respuesta) {
            super("La operacion respondio " + respuesta.status(), null, false, false);
            this.respuesta = respuesta;
        }

        public RespuestaHttp respuesta() {
            return respuesta;
        }
    }
}
