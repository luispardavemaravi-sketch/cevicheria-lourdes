package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

interface InsumoJpaRepository extends JpaRepository<InsumoEntity, Long> {
}
