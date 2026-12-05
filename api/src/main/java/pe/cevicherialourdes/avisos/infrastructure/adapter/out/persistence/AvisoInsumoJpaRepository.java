package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;

interface AvisoInsumoJpaRepository extends JpaRepository<AvisoInsumoEntity, Long> {

    @Query("SELECT count(a) > 0 FROM AvisoInsumoEntity a WHERE a.insumoId = :insumoId AND a.estado <> :listo")
    boolean existeConEstadoDistintoDe(Long insumoId, EstadoAviso listo);
}
