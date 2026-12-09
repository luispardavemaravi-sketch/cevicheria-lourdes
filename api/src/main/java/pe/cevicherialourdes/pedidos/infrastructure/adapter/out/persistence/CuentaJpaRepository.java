package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;

interface CuentaJpaRepository extends JpaRepository<CuentaEntity, Long> {

    /** Usa el indice unico parcial ux_cuenta_mesa_abierta (V1). */
    @Query("""
            select count(c) > 0 from CuentaEntity c
            where c.mesaNumero = :mesa and c.estado = pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta.ABIERTA
            """)
    boolean existeAbiertaEnMesa(@Param("mesa") Short mesa);

    Page<CuentaEntity> findByEstado(EstadoCuenta estado, Pageable pageable);

    /**
     * B-02. Filtros opcionales (null = sin filtro). Con {@code conPedidoListo = true} se excluyen las cuentas
     * ANULADA: por RN-20 sus pedidos ya LISTO no cambian de estado en la base, pero ya no hay nada por llevar.
     * El orden (abierta_en, id) lo pone el Pageable.
     */
    @Query("""
            select c from CuentaEntity c
            where (:estado is null or c.estado = :estado)
              and (:tipo is null or c.tipo = :tipo)
              and (:conPedidoListo = false or (
                    c.estado <> pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta.ANULADA
                    and exists (
                        select 1 from PedidoEntity p
                        where p.cuentaId = c.id
                          and p.estado = pe.cevicherialourdes.pedidos.domain.model.EstadoPedido.LISTO)))
            """)
    Page<CuentaEntity> buscar(@Param("estado") EstadoCuenta estado, @Param("tipo") TipoCuenta tipo,
                              @Param("conPedidoListo") boolean conPedidoListo, Pageable pageable);
}
