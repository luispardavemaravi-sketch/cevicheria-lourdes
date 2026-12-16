package pe.cevicherialourdes.reportes.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;

import org.springframework.stereotype.Component;

import jakarta.persistence.EntityManager;

import pe.cevicherialourdes.reportes.domain.model.DiaSinGasto;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteGanancia;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Tres consultas fijas por reporte. Ventas por {@code ix_cuenta_pagada_en} (V1), gastos por {@code ix_gasto_mes}
 * (V1) y el NOT EXISTS por {@code ix_gasto_fecha} (V11).
 */
@Component
class ReporteGananciaJpaAdapter implements ReporteGanancia {

    private final EntityManager em;

    ReporteGananciaJpaAdapter(EntityManager em) {
        this.em = em;
    }

    @Override
    public Dinero ventas(Instant desde, Instant hasta) {
        Object suma = em.createNativeQuery("""
                        SELECT COALESCE(SUM(c.total), 0) FROM cuenta c
                        WHERE c.estado = 'PAGADA' AND c.pagada_en >= :desde AND c.pagada_en < :hasta""")
                .setParameter("desde", desde).setParameter("hasta", hasta).getSingleResult();
        return Dinero.de((BigDecimal) suma);
    }

    @Override
    public GastosDelMes gastos(YearMonth mes) {
        Object[] fila = (Object[]) em.createNativeQuery("""
                        SELECT COALESCE(SUM(g.monto) FILTER (WHERE g.tipo = 'DIARIO'), 0),
                               COALESCE(SUM(g.monto) FILTER (WHERE g.tipo = 'FIJO'), 0)
                        FROM gasto g WHERE g.mes = :mes AND g.anulado = FALSE""")
                .setParameter("mes", mes.toString()).getSingleResult();
        return new GastosDelMes(Dinero.de((BigDecimal) fila[0]), Dinero.de((BigDecimal) fila[1]));
    }

    @Override
    public List<DiaSinGasto> diasConVentasSinGasto(Instant desde, Instant hasta, ZoneId zona) {
        @SuppressWarnings("unchecked")
        List<Object[]> filas = em.createNativeQuery("""
                        SELECT v.dia, SUM(v.total) FROM (
                          SELECT CAST(c.pagada_en AT TIME ZONE :zona AS date) AS dia, c.total
                          FROM cuenta c
                          WHERE c.estado = 'PAGADA' AND c.pagada_en >= :desde AND c.pagada_en < :hasta) v
                        WHERE NOT EXISTS (
                          SELECT 1 FROM gasto g
                          WHERE g.tipo = 'DIARIO' AND g.fecha = v.dia AND g.anulado = FALSE)
                        GROUP BY v.dia ORDER BY v.dia""")
                .setParameter("zona", zona.getId())
                .setParameter("desde", desde).setParameter("hasta", hasta)
                .getResultList();
        return filas.stream().map(f -> new DiaSinGasto(fecha(f[0]), Dinero.de((BigDecimal) f[1]))).toList();
    }

    private static LocalDate fecha(Object valor) {
        return switch (valor) {
            case LocalDate d -> d;
            case Date d -> d.toLocalDate();
            default -> throw new IllegalStateException("Tipo de fecha inesperado: " + valor.getClass());
        };
    }
}
