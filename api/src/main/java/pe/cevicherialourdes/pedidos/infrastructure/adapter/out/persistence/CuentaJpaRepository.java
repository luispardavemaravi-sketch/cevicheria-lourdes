package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;

interface CuentaJpaRepository extends JpaRepository<CuentaEntity, Long> {

    /** Usa el indice unico parcial ux_cuenta_mesa_abierta (V1). */
    @Query("""
            select count(c) > 0 from CuentaEntity c
            where c.mesaNumero = :mesa and c.estado = pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta.ABIERTA
            """)
    boolean existeAbiertaEnMesa(@Param("mesa") Short mesa);

    org.springframework.data.domain.Page<CuentaEntity> findByEstado(EstadoCuenta estado,
            org.springframework.data.domain.Pageable pageable);
}
