package pe.cevicherialourdes.shared.application.usecase;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;
import pe.cevicherialourdes.shared.domain.model.SolicitudIdempotente;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase;
import pe.cevicherialourdes.shared.domain.port.out.SolicitudIdempotenteRepositorio;

/**
 * Cada metodo es su propia transaccion, separada de la del caso de uso protegido: la reserva se confirma antes de
 * ejecutarlo (asi un reintento simultaneo la ve) y la respuesta se guarda despues de su commit.
 */
@Service
public class IdempotenciaService implements IdempotenciaUseCase {

    private static final Logger log = LoggerFactory.getLogger(IdempotenciaService.class);

    private final SolicitudIdempotenteRepositorio solicitudes;
    private final Clock clock;

    public IdempotenciaService(SolicitudIdempotenteRepositorio solicitudes, Clock clock) {
        this.solicitudes = solicitudes;
        this.clock = clock;
    }

    @Override
    @Transactional
    public Optional<RespuestaGuardada> reservar(UUID clave, String huella) {
        Instant ahora = clock.instant();
        Optional<SolicitudIdempotente> existente = solicitudes.buscar(clave);
        if (existente.isPresent() && existente.get().estaVencida(ahora)) {
            solicitudes.borrarVencidas(ahora);
            existente = Optional.empty();
        }
        if (existente.isEmpty() && solicitudes.insertarSiNoExiste(SolicitudIdempotente.enProceso(clave, huella, ahora))) {
            return Optional.empty();
        }
        // Ya existia, o la reservo otra solicitud entre la lectura y el insert.
        SolicitudIdempotente previa = existente.or(() -> solicitudes.buscar(clave))
                .orElseThrow(() -> new ConflictoNegocioException("SOLICITUD_EN_PROCESO",
                        "La solicitud con esta Idempotency-Key aun se esta procesando; espera unos segundos"));
        RespuestaGuardada respuesta = previa.repetir(huella);
        log.info("Idempotency-Key repetida: se devuelve la respuesta guardada ({})", respuesta.status());
        return Optional.of(respuesta);
    }

    @Override
    @Transactional
    public void completar(UUID clave, RespuestaGuardada respuesta) {
        solicitudes.completar(clave, respuesta);
    }

    @Override
    @Transactional
    public void liberar(UUID clave) {
        solicitudes.borrarEnProceso(clave);
    }

    @Override
    @Transactional
    public int purgarVencidas() {
        int borradas = solicitudes.borrarVencidas(clock.instant());
        if (borradas > 0) {
            log.info("Idempotency-Key: {} solicitudes vencidas borradas", borradas);
        }
        return borradas;
    }
}
