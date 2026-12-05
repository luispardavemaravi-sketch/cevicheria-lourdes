package pe.cevicherialourdes.shared.domain.port.out;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;
import pe.cevicherialourdes.shared.domain.model.SolicitudIdempotente;

public interface SolicitudIdempotenteRepositorio {

    /**
     * Si otra transaccion inserto la misma clave y no termina, espera a que termine.
     *
     * @return false si la clave ya existe (confirmada)
     */
    boolean insertarSiNoExiste(SolicitudIdempotente solicitud);

    Optional<SolicitudIdempotente> buscar(UUID clave);

    /** @throws IllegalStateException si la clave no esta (nunca deja la operacion sin respuesta) */
    void completar(UUID clave, RespuestaGuardada respuesta);

    void borrarSiVencida(UUID clave, Instant ahora);

    /** @return cuantas borro */
    int borrarVencidas(Instant ahora);
}
