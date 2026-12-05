package pe.cevicherialourdes.cocina.domain.model;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;

/**
 * HU-14: un pedido PENDIENTE tal como lo ve la cocina. Solo trae las lineas que se cocinan (RN-06) y no anuladas.
 *
 * @param mesa    null si es para llevar
 * @param cliente null si es de mesa
 * @param llegoEn cuando entro a la cola: al registrarse (mesa) o al pagarse (para llevar, RN-03)
 */
public record ComandaPendiente(Long pedidoId, Long cuentaId, Integer mesa, String cliente, Instant llegoEn,
                               List<Item> items) {

    public ComandaPendiente {
        Objects.requireNonNull(pedidoId, "pedidoId");
        Objects.requireNonNull(llegoEn, "llegoEn");
        items = items == null ? List.of() : List.copyOf(items);
    }

    /** @param nota null si no hay; {@code sin}: nombres de los acompanamientos quitados (HU-09) */
    public record Item(Long detalleId, String descripcion, int cantidad, String nota, List<String> sin) {

        public Item {
            sin = sin == null ? List.of() : List.copyOf(sin);
        }
    }

    /** Minutos completos desde que llego a la cola; nunca negativo (relojes desfasados). */
    public long minutosEsperando(Instant ahora) {
        return Math.max(0, Duration.between(llegoEn, ahora).toMinutes());
    }
}
