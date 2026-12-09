package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Component;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import pe.cevicherialourdes.pedidos.domain.model.AcompanamientoQuitado;
import pe.cevicherialourdes.pedidos.domain.model.DetallePedido;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.PedidoListoDeCuenta;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@Component
class PedidoPersistenceAdapter implements PedidoRepositorio {

    private final PedidoJpaRepository jpa;
    private final EntityManager em;

    PedidoPersistenceAdapter(PedidoJpaRepository jpa, EntityManager em) {
        this.jpa = jpa;
        this.em = em;
    }

    @Override
    public Pedido guardar(Pedido pedido) {
        return jpa.saveAndFlush(PedidoEntity.desde(pedido)).aDominio(pedido);
    }

    /**
     * 3 consultas fijas: el pedido, sus lineas no anuladas (descripcion, si va a cocina y si es taper salen de la
     * carta) y los acompanamientos quitados.
     */
    @Override
    public Optional<Pedido> buscarPorId(Long id) {
        return jpa.findById(id).map(e -> e.aDominio(lineasDe("d.pedido_id = :id", id).getOrDefault(id, List.of())));
    }

    /** 3 consultas fijas: los pedidos, las lineas no anuladas de toda la cuenta y sus acompanamientos quitados. */
    @Override
    public List<Pedido> deCuenta(Long cuentaId) {
        List<PedidoEntity> entidades = jpa.findByCuentaIdOrderByCreadoEnAscIdAsc(cuentaId);
        if (entidades.isEmpty()) {
            return List.of();
        }
        Map<Long, List<DetallePedido>> lineas = lineasDe(
                "d.pedido_id IN (SELECT p.id FROM pedido p WHERE p.cuenta_id = :id)", cuentaId);
        return entidades.stream().map(e -> e.aDominio(lineas.getOrDefault(e.getId(), List.of()))).toList();
    }

    /**
     * Doble barrera de concurrencia: (1) si la version leida ya no es la de la base, falla aqui mismo;
     * (2) si otro confirma entre esta lectura y el flush, el {@code UPDATE ... WHERE version = ?} no toca filas
     * y Hibernate lanza el mismo error. Ambos terminan en 409 CONFLICTO_CONCURRENTE.
     */
    @Override
    public Pedido actualizarEstado(Pedido pedido) {
        PedidoEntity e = jpa.findById(pedido.getId())
                .orElseThrow(() -> new ObjectOptimisticLockingFailureException(PedidoEntity.class, pedido.getId()));
        if (!Objects.equals(e.getVersion(), pedido.getVersion())) {
            throw new ObjectOptimisticLockingFailureException(PedidoEntity.class, pedido.getId());
        }
        e.copiarEstado(pedido);
        return jpa.saveAndFlush(e).aDominio(pedido.getDetalles());
    }

    /**
     * HU-12: {@code OPTIMISTIC_FORCE_INCREMENT}. Al confirmar, Hibernate ejecuta
     * {@code UPDATE pedido SET version = v + 1 WHERE id = ? AND version = v} aunque el pedido no haya cambiado; si
     * otro (MARCAR_LISTO) confirmo antes, no toca filas y la transaccion falla con
     * {@link ObjectOptimisticLockingFailureException} (409 CONFLICTO_CONCURRENTE). Si es este el que confirma
     * primero, el {@code UPDATE ... WHERE version = v} del otro es el que falla.
     */
    @Override
    public Optional<Pedido> buscarParaModificarItems(Long id) {
        return Optional.ofNullable(em.find(PedidoEntity.class, id, LockModeType.OPTIMISTIC_FORCE_INCREMENT))
                .map(e -> e.aDominio(lineasDe("d.pedido_id = :id", id).getOrDefault(id, List.of())));
    }

    @Override
    public boolean itemAnulado(Long pedidoId, Long itemId) {
        return ((Number) em.createNativeQuery(
                        "SELECT count(*) FROM detalle_pedido WHERE id = :item AND pedido_id = :pedido AND anulado = TRUE")
                .setParameter("item", itemId)
                .setParameter("pedido", pedidoId)
                .getSingleResult()).longValue() > 0;
    }

    /** Anulacion logica (RN-10): la fila queda con motivo, quien y cuando; nunca se borra. */
    @Override
    public Pedido registrarAnulacion(Pedido pedido, Pedido.ItemAnulado item) {
        PedidoEntity e = jpa.findById(pedido.getId())
                .orElseThrow(() -> new ObjectOptimisticLockingFailureException(PedidoEntity.class, pedido.getId()));
        DetallePedidoEntity detalle = em.find(DetallePedidoEntity.class, item.detalleId());
        if (detalle == null || !Objects.equals(detalle.pedidoId(), pedido.getId())) {
            throw new IllegalStateException("El item " + item.detalleId() + " no es del pedido " + pedido.getId());
        }
        detalle.anular(item.motivo(), item.por(), item.en());
        e.copiarEstado(pedido);
        em.flush();
        return e.aDominio(pedido.getDetalles());
    }

    /** Una cuenta para llevar tiene un pedido (RN-18): una consulta de ids y una lectura por pedido. */
    @Override
    public List<Pedido> pendientesDeCuenta(Long cuentaId) {
        return jpa.idsPendientesDeCuenta(cuentaId).stream().map(this::buscarPorId).flatMap(Optional::stream).toList();
    }

    @Override
    public List<PedidoListoDeCuenta> listosDeCuentas(List<Long> cuentaIds) {
        if (cuentaIds.isEmpty()) {
            return List.of();
        }
        return jpa.listosDeCuentas(cuentaIds).stream()
                .map(f -> new PedidoListoDeCuenta(largo(f[0]), largo(f[1]), instante(f[2]))).toList();
    }

    @Override
    public List<Long> idsListosDeCuenta(Long cuentaId) {
        return jpa.idsListosDeCuenta(cuentaId);
    }

    /**
     * Lineas no anuladas agrupadas por pedido. {@code filtro} es una condicion fija sobre {@code d}
     * (nunca texto del usuario) con el parametro {@code :id}.
     */
    private Map<Long, List<DetallePedido>> lineasDe(String filtro, Long id) {
        @SuppressWarnings("unchecked")
        List<Object[]> sinFilas = em.createNativeQuery("""
                        SELECT s.detalle_id, a.id, a.nombre
                        FROM detalle_sin_acompanamiento s
                        JOIN acompanamiento a ON a.id = s.acompanamiento_id
                        JOIN detalle_pedido d ON d.id = s.detalle_id
                        WHERE """ + " " + filtro)
                .setParameter("id", id)
                .getResultList();
        Map<Long, List<AcompanamientoQuitado>> sin = new LinkedHashMap<>();
        for (Object[] f : sinFilas) {
            sin.computeIfAbsent(largo(f[0]), k -> new ArrayList<>())
                    .add(new AcompanamientoQuitado(largo(f[1]), (String) f[2]));
        }

        @SuppressWarnings("unchecked")
        List<Object[]> filas = em.createNativeQuery("""
                        SELECT d.id, d.producto_id, d.presentacion_id,
                               pr.nombre || COALESCE(' ' || pe.nombre, '') AS descripcion,
                               d.cantidad, d.precio_unitario, pr.requiere_cocina, pr.categoria = 'TAPER' AS es_taper,
                               d.nota, d.pedido_id
                        FROM detalle_pedido d
                        JOIN producto pr ON pr.id = d.producto_id
                        LEFT JOIN presentacion pe ON pe.id = d.presentacion_id
                        WHERE d.anulado = FALSE AND """ + " " + filtro + """

                        ORDER BY d.id""")
                .setParameter("id", id)
                .getResultList();
        Map<Long, List<DetallePedido>> porPedido = new LinkedHashMap<>();
        for (Object[] f : filas) {
            porPedido.computeIfAbsent(largo(f[9]), k -> new ArrayList<>()).add(DetallePedido.reconstituir(
                    largo(f[0]), largo(f[1]), f[2] == null ? null : largo(f[2]), (String) f[3],
                    ((Number) f[4]).intValue(), Dinero.de((BigDecimal) f[5]), (Boolean) f[6], (Boolean) f[7],
                    (String) f[8], sin.getOrDefault(largo(f[0]), List.of())));
        }
        return porPedido;
    }

    /** El driver devuelve timestamptz como Instant u OffsetDateTime segun la version: se aceptan ambos. */
    private static Instant instante(Object valor) {
        return valor instanceof OffsetDateTime odt ? odt.toInstant() : (Instant) valor;
    }

    private static Long largo(Object valor) {
        return ((Number) valor).longValue();
    }
}
