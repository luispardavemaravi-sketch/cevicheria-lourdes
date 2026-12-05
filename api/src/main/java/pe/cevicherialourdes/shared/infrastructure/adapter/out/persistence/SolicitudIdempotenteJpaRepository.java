package pe.cevicherialourdes.shared.infrastructure.adapter.out.persistence;

import java.time.Instant;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface SolicitudIdempotenteJpaRepository extends JpaRepository<SolicitudIdempotenteEntity, UUID> {

    /**
     * ON CONFLICT DO NOTHING: si otra transaccion inserto la misma clave y no termina, espera. Si esa confirma,
     * devuelve 0; si revierte, inserta y devuelve 1.
     */
    @Modifying
    @Query(value = """
            INSERT INTO solicitud_idempotente (clave, huella, estado, creada_en, expira_en)
            VALUES (:clave, :huella, 'EN_PROCESO', :creadaEn, :expiraEn)
            ON CONFLICT (clave) DO NOTHING""", nativeQuery = true)
    int insertarSiNoExiste(UUID clave, String huella, Instant creadaEn, Instant expiraEn);

    @Modifying
    @Query(value = """
            UPDATE solicitud_idempotente
            SET estado = 'COMPLETADA', status_http = :status, content_type = :contentType, cuerpo = :cuerpo
            WHERE clave = :clave AND estado = 'EN_PROCESO'""", nativeQuery = true)
    int completar(UUID clave, short status, String contentType, String cuerpo);

    @Modifying
    @Query(value = "DELETE FROM solicitud_idempotente WHERE clave = :clave AND expira_en <= :ahora",
            nativeQuery = true)
    int borrarSiVencida(UUID clave, Instant ahora);

    @Modifying
    @Query(value = "DELETE FROM solicitud_idempotente WHERE expira_en <= :ahora", nativeQuery = true)
    int borrarVencidas(Instant ahora);
}
