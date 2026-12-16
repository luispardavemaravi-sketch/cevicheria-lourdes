package pe.cevicherialourdes.gastos.infrastructure.adapter.out.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import pe.cevicherialourdes.gastos.domain.model.TipoGasto;

public interface GastoJpaRepository extends JpaRepository<GastoEntity, Long> {

    @Query("""
            SELECT g FROM GastoEntity g
            WHERE g.mes = :mes
              AND (:tipo IS NULL OR g.tipo = :tipo)
              AND (:incluirAnulados = TRUE OR g.anulado = FALSE)
            """)
    Page<GastoEntity> buscar(@Param("mes") String mes,
                             @Param("tipo") TipoGasto tipo,
                             @Param("incluirAnulados") boolean incluirAnulados,
                             Pageable pageable);
}
