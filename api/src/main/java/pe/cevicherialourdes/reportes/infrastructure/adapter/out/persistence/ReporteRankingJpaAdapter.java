package pe.cevicherialourdes.reportes.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Component;

import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import pe.cevicherialourdes.reportes.domain.model.PlatoVendido;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteRanking;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/**
 * HU-26: dos consultas agregadas por pagina (cuantos platos se vendieron y la pagina del ranking), sin importar el
 * rango ni cuantas cuentas haya. Filtra por {@code ix_cuenta_pagada_en} (V1). Mismos criterios que HU-24.
 */
@Component
class ReporteRankingJpaAdapter implements ReporteRanking {

    /** RN-09 y RN-10: solo PAGADA, sin lineas anuladas ni pedidos ANULADO; solo platos (no bebidas ni taper). */
    private static final String VENDIDOS = """
            FROM detalle_pedido d
            JOIN pedido p ON p.id = d.pedido_id
            JOIN cuenta c ON c.id = p.cuenta_id
            JOIN producto pr ON pr.id = d.producto_id
            WHERE c.estado = 'PAGADA' AND c.pagada_en >= :desde AND c.pagada_en < :hasta
              AND d.anulado = FALSE AND p.estado <> 'ANULADO' AND pr.categoria = 'PLATO'
            """;

    private final EntityManager em;

    ReporteRankingJpaAdapter(EntityManager em) {
        this.em = em;
    }

    @Override
    public Pagina<PlatoVendido> platos(Instant desde, Instant hasta, Paginacion paginacion) {
        long total = ((Number) periodo(em.createNativeQuery("SELECT count(DISTINCT d.producto_id) " + VENDIDOS),
                desde, hasta).getSingleResult()).longValue();
        long saltar = (long) paginacion.pagina() * paginacion.tamano();

        @SuppressWarnings("unchecked")
        List<Object[]> filas = periodo(em.createNativeQuery("""
                        SELECT d.producto_id, pr.nombre, SUM(d.cantidad) AS cantidad,
                               SUM(d.cantidad * d.precio_unitario) AS importe
                        """ + VENDIDOS + """
                        GROUP BY d.producto_id, pr.nombre
                        ORDER BY cantidad DESC, importe DESC, pr.nombre, d.producto_id
                        LIMIT :tamano OFFSET :saltar"""), desde, hasta)
                .setParameter("tamano", paginacion.tamano())
                .setParameter("saltar", saltar)
                .getResultList();

        List<PlatoVendido> platos = new ArrayList<>(filas.size());
        for (int i = 0; i < filas.size(); i++) {
            Object[] f = filas.get(i);
            platos.add(new PlatoVendido((int) (saltar + i + 1), ((Number) f[0]).longValue(), (String) f[1],
                    ((Number) f[2]).longValue(), Dinero.de((BigDecimal) f[3])));
        }
        return new Pagina<>(platos, paginacion.pagina(), paginacion.tamano(), total);
    }

    private static Query periodo(Query q, Instant desde, Instant hasta) {
        return q.setParameter("desde", desde).setParameter("hasta", hasta);
    }
}
