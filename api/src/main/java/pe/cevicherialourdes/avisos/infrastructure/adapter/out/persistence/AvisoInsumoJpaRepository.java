package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import java.time.Instant;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;

interface AvisoInsumoJpaRepository extends JpaRepository<AvisoInsumoEntity, Long> {

    @Query("SELECT count(a) > 0 FROM AvisoInsumoEntity a WHERE a.insumoId = :insumoId AND a.estado <> :listo")
    boolean existeConEstadoDistintoDe(Long insumoId, EstadoAviso listo);

    /** Compare-and-set: 0 filas si el estado ya no es {@code anterior}. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            UPDATE AvisoInsumoEntity a SET a.estado = :nuevo, a.preparandoEn = :preparandoEn, a.listoEn = :listoEn
            WHERE a.id = :id AND a.estado = :anterior""")
    int cambiarEstado(Long id, EstadoAviso anterior, EstadoAviso nuevo, Instant preparandoEn, Instant listoEn);
}
