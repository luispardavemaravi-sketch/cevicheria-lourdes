package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;

interface AvisoInsumoJpaRepository extends JpaRepository<AvisoInsumoEntity, Long> {

    Optional<AvisoInsumoEntity> findFirstByInsumoIdAndEstadoNot(Long insumoId, EstadoAviso estado);

    /** RN-19, compare-and-set: 0 filas si ya no esta con {@code anterior} o ya esta LISTO. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            UPDATE AvisoInsumoEntity a SET a.prioridad = :nueva
            WHERE a.id = :id AND a.prioridad = :anterior AND a.estado <> :listo""")
    int cambiarPrioridad(Long id, Prioridad anterior, Prioridad nueva, EstadoAviso listo);

    /** Compare-and-set: 0 filas si el estado ya no es {@code anterior}. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            UPDATE AvisoInsumoEntity a SET a.estado = :nuevo, a.preparandoEn = :preparandoEn, a.listoEn = :listoEn
            WHERE a.id = :id AND a.estado = :anterior""")
    int cambiarEstado(Long id, EstadoAviso anterior, EstadoAviso nuevo, Instant preparandoEn, Instant listoEn);
}
