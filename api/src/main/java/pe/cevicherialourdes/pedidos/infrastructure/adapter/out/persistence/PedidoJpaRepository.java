package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

interface PedidoJpaRepository extends JpaRepository<PedidoEntity, Long> {

    @org.springframework.data.jpa.repository.Query(value = """
            SELECT id FROM pedido WHERE cuenta_id = :cuentaId AND estado = 'PENDIENTE'
            ORDER BY creado_en, id""", nativeQuery = true)
    java.util.List<Long> idsPendientesDeCuenta(Long cuentaId);

    @org.springframework.data.jpa.repository.Query(value = """
            SELECT id FROM pedido WHERE cuenta_id = :cuentaId AND estado = 'LISTO'
            ORDER BY creado_en, id""", nativeQuery = true)
    java.util.List<Long> idsListosDeCuenta(Long cuentaId);

    /** B-01: una cuenta tiene pocos pedidos (los de una mesa en un turno). */
    java.util.List<PedidoEntity> findByCuentaIdOrderByCreadoEnAscIdAsc(Long cuentaId);

    /** B-02: [cuenta_id, id, listo_en] de los pedidos LISTO de esas cuentas. */
    @org.springframework.data.jpa.repository.Query(value = """
            SELECT cuenta_id, id, listo_en FROM pedido
            WHERE estado = 'LISTO' AND cuenta_id IN (:cuentaIds)
            ORDER BY listo_en, id""", nativeQuery = true)
    java.util.List<Object[]> listosDeCuentas(java.util.List<Long> cuentaIds);
}
