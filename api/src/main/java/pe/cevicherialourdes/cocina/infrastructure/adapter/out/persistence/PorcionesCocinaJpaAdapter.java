package pe.cevicherialourdes.cocina.infrastructure.adapter.out.persistence;

import java.time.Instant;
import java.util.List;

import org.springframework.stereotype.Component;

import jakarta.persistence.EntityManager;

import pe.cevicherialourdes.cocina.domain.model.PorcionesPlato;
import pe.cevicherialourdes.cocina.domain.port.out.PorcionesCocina;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/** Tres consultas fijas por pagina (total de platos, pagina, totales), agregadas en PostgreSQL. */
@Component
class PorcionesCocinaJpaAdapter implements PorcionesCocina {

    private static final String LLEGO_EN = "CASE WHEN c.tipo = 'PARA_LLEVAR' THEN c.pagada_en ELSE p.creado_en END";

    /** Mismo criterio de "esta en cocina" que la cola (HU-14), sin limitarse a PENDIENTE. */
    private static final String DEL_DIA = """
            FROM detalle_pedido d
            JOIN pedido p ON p.id = d.pedido_id
            JOIN cuenta c ON c.id = p.cuenta_id
            JOIN producto pr ON pr.id = d.producto_id
            WHERE d.anulado = FALSE AND pr.requiere_cocina = TRUE AND p.estado <> 'ANULADO'
              AND ((c.tipo = 'MESA' AND c.estado <> 'ANULADA') OR c.estado = 'PAGADA')
              AND %s >= :desde AND %s < :hasta""".formatted(LLEGO_EN, LLEGO_EN);

    private static final String PENDIENTES = "SUM(CASE WHEN p.estado = 'PENDIENTE' THEN d.cantidad ELSE 0 END)";

    private final EntityManager em;

    PorcionesCocinaJpaAdapter(EntityManager em) {
        this.em = em;
    }

    @Override
    public Pagina<PorcionesPlato> porPlato(Instant desde, Instant hasta, Paginacion paginacion) {
        long platos = ((Number) em.createNativeQuery("SELECT count(DISTINCT pr.id) " + DEL_DIA)
                .setParameter("desde", desde).setParameter("hasta", hasta).getSingleResult()).longValue();
        @SuppressWarnings("unchecked")
        List<Object[]> filas = em.createNativeQuery("SELECT pr.id, pr.nombre, SUM(d.cantidad) AS vendidas, "
                        + PENDIENTES + " AS pendientes " + DEL_DIA + " GROUP BY pr.id, pr.nombre "
                        + "ORDER BY pendientes DESC, pr.nombre, pr.id LIMIT :tamano OFFSET :saltar")
                .setParameter("desde", desde).setParameter("hasta", hasta)
                .setParameter("tamano", paginacion.tamano())
                .setParameter("saltar", (long) paginacion.pagina() * paginacion.tamano())
                .getResultList();
        List<PorcionesPlato> contenido = filas.stream().map(f -> new PorcionesPlato(((Number) f[0]).longValue(),
                (String) f[1], ((Number) f[2]).longValue(), ((Number) f[3]).longValue())).toList();
        return new Pagina<>(contenido, paginacion.pagina(), paginacion.tamano(), platos);
    }

    @Override
    public Totales totales(Instant desde, Instant hasta) {
        Object[] fila = (Object[]) em.createNativeQuery("SELECT COALESCE(SUM(d.cantidad), 0), COALESCE("
                        + PENDIENTES + ", 0) " + DEL_DIA)
                .setParameter("desde", desde).setParameter("hasta", hasta).getSingleResult();
        return new Totales(((Number) fila[0]).longValue(), ((Number) fila[1]).longValue());
    }
}
