package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

interface InsumoJpaRepository extends JpaRepository<InsumoEntity, Long> {

    Page<InsumoEntity> findByActivoTrue(Pageable pageable);
}
