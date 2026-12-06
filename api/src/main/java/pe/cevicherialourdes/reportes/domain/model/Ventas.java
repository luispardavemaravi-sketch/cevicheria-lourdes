package pe.cevicherialourdes.reportes.domain.model;

import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Ventas de un periodo: solo cuentas PAGADA (RN-09), asi las ANULADA y las abiertas no suman. {@code porMetodo} trae
 * siempre todos los metodos (en cero si no hubo).
 */
public record Ventas(Dinero total, Map<MetodoCobro, Dinero> porMetodo, List<VentaProducto> porProducto,
                     long cuentasMesa, long cuentasParaLlevar, long pedidosMesa, long pedidosParaLlevar) {

    public static final Ventas NINGUNA = new Ventas(Dinero.CERO, Map.of(), List.of(), 0, 0, 0, 0);

    public Ventas {
        Objects.requireNonNull(total, "total");
        EnumMap<MetodoCobro, Dinero> completo = new EnumMap<>(MetodoCobro.class);
        for (MetodoCobro m : MetodoCobro.values()) {
            completo.put(m, porMetodo == null ? Dinero.CERO : porMetodo.getOrDefault(m, Dinero.CERO));
        }
        porMetodo = Collections.unmodifiableMap(completo);
        porProducto = porProducto == null ? List.of() : List.copyOf(porProducto);
    }

    public Dinero de(MetodoCobro metodo) {
        return porMetodo.get(metodo);
    }
}
