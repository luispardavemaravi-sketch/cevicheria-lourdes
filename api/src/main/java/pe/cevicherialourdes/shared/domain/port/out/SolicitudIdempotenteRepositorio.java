package pe.cevicherialourdes.shared.domain.port.out;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;
import pe.cevicherialourdes.shared.domain.model.SolicitudIdempotente;

public interface SolicitudIdempotenteRepositorio {

    /** @return false si la clave ya existe (otra solicitud la reservo, aunque sea al mismo tiempo) */
    boolean insertarSiNoExiste(SolicitudIdempotente solicitud);

    Optional<SolicitudIdempotente> buscar(UUID clave);

    void completar(UUID clave, RespuestaGuardada respuesta);

    /** Borra la clave si sigue EN_PROCESO. */
    void borrarEnProceso(UUID clave);

    /** @return cuantas borro */
    int borrarVencidas(Instant ahora);
}
