package pe.cevicherialourdes.cocina.infrastructure.adapter.out.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import jakarta.persistence.EntityManager;
import pe.cevicherialourdes.cocina.domain.model.ComandaPendiente;
import pe.cevicherialourdes.cocina.domain.port.out.ColaCocina;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/**
 * Modelo de lectura de la cola (HU-14) sobre las tablas de pedidos. Sin N+1: una pagina cuesta como maximo
 * 4 consultas, sin importar cuantos pedidos, lineas o acompanamientos quitados traiga:
 * <ol>
 *   <li>total de pedidos en cola;</li>
 *   <li>la pagina de pedidos (usa {@code ix_pedido_estado_creado});</li>
 *   <li>las lineas de cocina de esos pedidos, con su descripcion (producto + presentacion);</li>
 *   <li>los nombres de los acompanamientos quitados de esas lineas (HU-09).</li>
 * </ol>
 * Si la pagina viene vacia, solo se hacen las dos primeras.
 */
@Component
class ColaCocinaJpaAdapter implements ColaCocina {

    /** RN-03: para llevar entra a la cola cuando se paga. */
    private static final String EN_COLA = """
            FROM pedido p JOIN cuenta c ON c.id = p.cuenta_id
            WHERE p.estado = 'PENDIENTE' AND ((c.tipo = 'MESA' AND c.estado <> 'ANULADA') OR c.estado = 'PAGADA')""";

    private static final String LLEGO_EN = "CASE WHEN c.tipo = 'PARA_LLEVAR' THEN c.pagada_en ELSE p.creado_en END";

    private final EntityManager em;

    ColaCocinaJpaAdapter(EntityManager em) {
        this.em = em;
    }

    @Override
    public Pagina<ComandaPendiente> pendientes(Paginacion paginacion) {
        long total = ((Number) em.createNativeQuery("SELECT count(*) " + EN_COLA).getSingleResult()).longValue();

        @SuppressWarnings("unchecked")
        List<Object[]> filas = em.createNativeQuery("SELECT p.id, p.cuenta_id, c.mesa_numero, c.cliente_nombre, "
                        + LLEGO_EN + " AS llego_en " + EN_COLA + " ORDER BY llego_en, p.id LIMIT :tamano OFFSET :desde")
                .setParameter("tamano", paginacion.tamano())
                .setParameter("desde", (long) paginacion.pagina() * paginacion.tamano())
                .getResultList();
        if (filas.isEmpty()) {
            return new Pagina<>(List.of(), paginacion.pagina(), paginacion.tamano(), total);
        }

        List<Long> pedidoIds = filas.stream().map(f -> largo(f[0])).toList();
        Map<Long, List<String>> sinPorDetalle = acompanamientosQuitados(pedidoIds);
        Map<Long, List<ComandaPendiente.Item>> itemsPorPedido = items(pedidoIds, sinPorDetalle);

        List<ComandaPendiente> comandas = filas.stream().map(f -> new ComandaPendiente(largo(f[0]), largo(f[1]),
                f[2] == null ? null : ((Number) f[2]).intValue(), (String) f[3], instante(f[4]),
                itemsPorPedido.getOrDefault(largo(f[0]), List.of()))).toList();
        return new Pagina<>(comandas, paginacion.pagina(), paginacion.tamano(), total);
    }

    /** RN-06 y RN-10: solo lineas que se cocinan y no anuladas. */
    private Map<Long, List<ComandaPendiente.Item>> items(List<Long> pedidoIds, Map<Long, List<String>> sin) {
        @SuppressWarnings("unchecked")
        List<Object[]> filas = em.createNativeQuery("""
                        SELECT d.id, d.pedido_id, pr.nombre || COALESCE(' ' || pe.nombre, '') AS descripcion,
                               d.cantidad, d.nota
                        FROM detalle_pedido d
                        JOIN producto pr ON pr.id = d.producto_id
                        LEFT JOIN presentacion pe ON pe.id = d.presentacion_id
                        WHERE d.pedido_id IN (:ids) AND d.anulado = FALSE AND pr.requiere_cocina = TRUE
                        ORDER BY d.pedido_id, d.id""")
                .setParameter("ids", pedidoIds)
                .getResultList();
        Map<Long, List<ComandaPendiente.Item>> porPedido = new LinkedHashMap<>();
        for (Object[] f : filas) {
            Long detalleId = largo(f[0]);
            porPedido.computeIfAbsent(largo(f[1]), k -> new ArrayList<>()).add(new ComandaPendiente.Item(detalleId,
                    (String) f[2], ((Number) f[3]).intValue(), (String) f[4], sin.getOrDefault(detalleId, List.of())));
        }
        return porPedido;
    }

    private Map<Long, List<String>> acompanamientosQuitados(List<Long> pedidoIds) {
        @SuppressWarnings("unchecked")
        List<Object[]> filas = em.createNativeQuery("""
                        SELECT s.detalle_id, a.nombre
                        FROM detalle_sin_acompanamiento s
                        JOIN acompanamiento a ON a.id = s.acompanamiento_id
                        JOIN detalle_pedido d ON d.id = s.detalle_id
                        WHERE d.pedido_id IN (:ids)
                        ORDER BY s.detalle_id, a.nombre""")
                .setParameter("ids", pedidoIds)
                .getResultList();
        Map<Long, List<String>> porDetalle = new LinkedHashMap<>();
        for (Object[] f : filas) {
            porDetalle.computeIfAbsent(largo(f[0]), k -> new ArrayList<>()).add((String) f[1]);
        }
        return porDetalle;
    }

    private static Long largo(Object valor) {
        return ((Number) valor).longValue();
    }

    private static Instant instante(Object valor) {
        return switch (valor) {
            case Instant i -> i;
            case OffsetDateTime o -> o.toInstant();
            case Timestamp t -> t.toInstant();
            default -> throw new IllegalStateException("Tipo de fecha inesperado: " + valor.getClass());
        };
    }
}
