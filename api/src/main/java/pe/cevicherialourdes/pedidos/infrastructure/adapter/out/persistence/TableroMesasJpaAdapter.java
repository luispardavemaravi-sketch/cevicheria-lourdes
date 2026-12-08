package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;

import org.springframework.stereotype.Component;

import jakarta.persistence.EntityManager;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.SituacionMesa;
import pe.cevicherialourdes.pedidos.domain.port.out.TableroMesas;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * HU-11 en una sola consulta: las 14 mesas con LEFT JOIN a su cuenta ABIERTA (indice unico parcial
 * {@code ux_cuenta_mesa_abierta}) y a sus pedidos LISTO ({@code ix_pedido_cuenta}), agrupado por mesa.
 * Una cuenta ANULADA o PAGADA no cuenta: la mesa queda libre.
 */
@Component
class TableroMesasJpaAdapter implements TableroMesas {

    private static final String SELECT = """
            SELECT m.numero, c.id, c.total, c.abierta_en, count(p.id) AS listos
            FROM mesa m
            LEFT JOIN cuenta c ON c.mesa_numero = m.numero AND c.estado = 'ABIERTA'
            LEFT JOIN pedido p ON p.cuenta_id = c.id AND p.estado = 'LISTO'
            """;
    private static final String AGRUPAR = " GROUP BY m.numero, c.id, c.total, c.abierta_en";

    private final EntityManager em;

    TableroMesasJpaAdapter(EntityManager em) {
        this.em = em;
    }

    @Override
    public List<SituacionMesa> todas() {
        @SuppressWarnings("unchecked")
        List<Object[]> filas = em.createNativeQuery(SELECT + AGRUPAR + " ORDER BY m.numero").getResultList();
        return filas.stream().map(TableroMesasJpaAdapter::situacion).toList();
    }

    /** HU-16: misma consulta para una mesa (por PK). Ve lo ya escrito (flush) en la transaccion en curso. */
    @Override
    public SituacionMesa deMesa(NumeroMesa mesa) {
        Object[] fila = (Object[]) em.createNativeQuery(SELECT + " WHERE m.numero = :mesa" + AGRUPAR)
                .setParameter("mesa", (short) mesa.valor())
                .getSingleResult();
        return situacion(fila);
    }

    private static SituacionMesa situacion(Object[] f) {
        NumeroMesa mesa = new NumeroMesa(((Number) f[0]).intValue());
        if (f[1] == null) {
            return SituacionMesa.libre(mesa);
        }
        return SituacionMesa.ocupada(mesa, ((Number) f[1]).longValue(), Dinero.de((BigDecimal) f[2]),
                instante(f[3]), ((Number) f[4]).intValue());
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
