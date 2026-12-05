package pe.cevicherialourdes.shared.infrastructure.adapter.out.persistence;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;
import pe.cevicherialourdes.shared.domain.model.SolicitudIdempotente;
import pe.cevicherialourdes.shared.domain.port.out.SolicitudIdempotenteRepositorio;

@Component
public class SolicitudIdempotentePersistenceAdapter implements SolicitudIdempotenteRepositorio {

    private static final Logger log = LoggerFactory.getLogger(SolicitudIdempotentePersistenceAdapter.class);

    private final SolicitudIdempotenteJpaRepository jpa;

    public SolicitudIdempotentePersistenceAdapter(SolicitudIdempotenteJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public boolean insertarSiNoExiste(SolicitudIdempotente s) {
        return jpa.insertarSiNoExiste(s.getClave(), s.getHuella(), s.getCreadaEn(), s.getExpiraEn()) == 1;
    }

    @Override
    public Optional<SolicitudIdempotente> buscar(UUID clave) {
        return jpa.findById(clave).map(SolicitudIdempotenteEntity::aDominio);
    }

    @Override
    public void completar(UUID clave, RespuestaGuardada r) {
        if (jpa.completar(clave, (short) r.status(), r.contentType(), r.cuerpo()) == 0) {
            log.warn("Idempotency-Key: no se encontro la reserva EN_PROCESO para guardar la respuesta");
        }
    }

    @Override
    public void borrarEnProceso(UUID clave) {
        jpa.borrarEnProceso(clave);
    }

    @Override
    public int borrarVencidas(Instant ahora) {
        return jpa.borrarVencidas(ahora);
    }
}
