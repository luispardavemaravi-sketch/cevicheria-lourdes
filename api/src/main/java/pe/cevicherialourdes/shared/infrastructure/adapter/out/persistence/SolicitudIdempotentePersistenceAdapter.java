package pe.cevicherialourdes.shared.infrastructure.adapter.out.persistence;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Component;

import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;
import pe.cevicherialourdes.shared.domain.model.SolicitudIdempotente;
import pe.cevicherialourdes.shared.domain.port.out.SolicitudIdempotenteRepositorio;

@Component
public class SolicitudIdempotentePersistenceAdapter implements SolicitudIdempotenteRepositorio {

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
        if (jpa.completar(clave, (short) r.status(), r.contentType(), r.cuerpo()) != 1) {
            throw new IllegalStateException("No se encontro la clave EN_PROCESO para guardar la respuesta");
        }
    }

    @Override
    public void borrarSiVencida(UUID clave, Instant ahora) {
        jpa.borrarSiVencida(clave, ahora);
    }

    @Override
    public int borrarVencidas(Instant ahora) {
        return jpa.borrarVencidas(ahora);
    }
}
