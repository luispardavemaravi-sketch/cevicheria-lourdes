package pe.cevicherialourdes.shared.infrastructure.adapter.out.persistence;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;
import pe.cevicherialourdes.shared.domain.model.SolicitudIdempotente;

/** Solo lectura desde JPA: se inserta y actualiza con SQL nativo ({@link SolicitudIdempotenteJpaRepository}). */
@Entity
@Table(name = "solicitud_idempotente")
public class SolicitudIdempotenteEntity {

    @Id
    private UUID clave;

    @Column(nullable = false, length = 64)
    private String huella;

    @Column(nullable = false, length = 12)
    private String estado;

    @Column(name = "status_http")
    private Short statusHttp;

    @Column(name = "content_type", length = 100)
    private String contentType;

    @Column(columnDefinition = "text")
    private String cuerpo;

    @Column(name = "creada_en", nullable = false)
    private Instant creadaEn;

    @Column(name = "expira_en", nullable = false)
    private Instant expiraEn;

    protected SolicitudIdempotenteEntity() {
    }

    SolicitudIdempotente aDominio() {
        RespuestaGuardada respuesta = statusHttp == null ? null
                : new RespuestaGuardada(statusHttp, contentType, cuerpo == null ? "" : cuerpo);
        return SolicitudIdempotente.reconstituir(clave, huella, respuesta, creadaEn, expiraEn);
    }
}
