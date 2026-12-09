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
}
