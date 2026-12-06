package pe.cevicherialourdes.reportes.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;

import pe.cevicherialourdes.reportes.domain.model.MetodoCobro;
import pe.cevicherialourdes.reportes.domain.model.VentaProducto;
import pe.cevicherialourdes.reportes.domain.model.Ventas;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteVentas;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Cuatro consultas agregadas, sin importar cuantas cuentas haya: resumen de cuentas, pagos por metodo, pedidos por
 * tipo y lineas por producto. Usa {@code ix_cuenta_pagada_en} (V1).
 */
@Component
class ReporteVentasJpaAdapter implements ReporteVentas {

    /** RN-09: solo PAGADA (ni ABIERTA ni ANULADA). */
    private static final String PAGADAS = "c.estado = 'PAGADA' AND c.pagada_en >= :desde AND c.pagada_en < :hasta";

    private final EntityManager em;

    ReporteVentasJpaAdapter(EntityManager em) {
        this.em = em;
    }

    @Override
    public Ventas ventas(Instant desde, Instant hasta) {
        Object[] resumen = (Object[]) periodo(em.createNativeQuery("""
                SELECT COALESCE(SUM(c.total), 0),
                       COUNT(*) FILTER (WHERE c.tipo = 'MESA'),
                       COUNT(*) FILTER (WHERE c.tipo = 'PARA_LLEVAR')
                FROM cuenta c WHERE\s""" + PAGADAS), desde, hasta).getSingleResult();

        Map<MetodoCobro, Dinero> porMetodo = new EnumMap<>(MetodoCobro.class);
        for (Object[] f : filas(periodo(em.createNativeQuery("""
                SELECT p.metodo, SUM(p.monto) FROM pago p JOIN cuenta c ON c.id = p.cuenta_id
                WHERE\s""" + PAGADAS + " GROUP BY p.metodo"), desde, hasta))) {
            porMetodo.put(MetodoCobro.valueOf((String) f[0]), Dinero.de((BigDecimal) f[1]));
        }

        Object[] pedidos = (Object[]) periodo(em.createNativeQuery("""
                SELECT COUNT(*) FILTER (WHERE c.tipo = 'MESA'), COUNT(*) FILTER (WHERE c.tipo = 'PARA_LLEVAR')
                FROM pedido p JOIN cuenta c ON c.id = p.cuenta_id
                WHERE p.estado <> 'ANULADO' AND\s""" + PAGADAS), desde, hasta).getSingleResult();

        List<VentaProducto> porProducto = filas(periodo(em.createNativeQuery("""
                SELECT d.producto_id, d.presentacion_id, pr.nombre || COALESCE(' ' || pe.nombre, '') AS descripcion,
                       pr.categoria, SUM(d.cantidad), SUM(d.cantidad * d.precio_unitario) AS importe
                FROM detalle_pedido d
                JOIN pedido p ON p.id = d.pedido_id
                JOIN cuenta c ON c.id = p.cuenta_id
                JOIN producto pr ON pr.id = d.producto_id
                LEFT JOIN presentacion pe ON pe.id = d.presentacion_id
                WHERE d.anulado = FALSE AND p.estado <> 'ANULADO' AND\s""" + PAGADAS + """

                GROUP BY d.producto_id, d.presentacion_id, pr.nombre, pe.nombre, pr.categoria
                ORDER BY importe DESC, descripcion"""), desde, hasta)).stream()
                .map(f -> new VentaProducto(largo(f[0]), f[1] == null ? null : largo(f[1]), (String) f[2],
                        (String) f[3], largo(f[4]), Dinero.de((BigDecimal) f[5])))
                .toList();

        return new Ventas(Dinero.de((BigDecimal) resumen[0]), porMetodo, porProducto, largo(resumen[1]),
                largo(resumen[2]), largo(pedidos[0]), largo(pedidos[1]));
    }

    private static Query periodo(Query q, Instant desde, Instant hasta) {
        return q.setParameter("desde", desde).setParameter("hasta", hasta);
    }

    @SuppressWarnings("unchecked")
    private static List<Object[]> filas(Query q) {
        return q.getResultList();
    }

    private static long largo(Object valor) {
        return ((Number) valor).longValue();
    }
}
