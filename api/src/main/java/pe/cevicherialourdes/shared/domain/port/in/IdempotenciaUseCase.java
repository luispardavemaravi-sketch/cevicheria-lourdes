package pe.cevicherialourdes.shared.domain.port.in;

import java.util.Optional;
import java.util.UUID;

import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;

/** Issue #14: Idempotency-Key en los POST que crean pedidos o cobran. */
public interface IdempotenciaUseCase {

    /**
     * Reserva la clave antes de ejecutar la solicitud (se confirma de inmediato, en su propia transaccion).
     *
     * @return vacio si es la primera vez (hay que ejecutar); la respuesta guardada si es un reintento ya terminado
     * @throws pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException     422 IDEMPOTENCY_KEY_REUTILIZADA
     * @throws pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException 409 SOLICITUD_EN_PROCESO
     */
    Optional<RespuestaGuardada> reservar(UUID clave, String huella);

    /** Guarda la respuesta 2xx: los reintentos la reciben sin volver a ejecutar. */
    void completar(UUID clave, RespuestaGuardada respuesta);

    /** La solicitud no termino en 2xx (no creo nada): se libera la clave para poder reintentar. */
    void liberar(UUID clave);

    /** Borra las vencidas (24 h). @return cuantas */
    int purgarVencidas();
}
