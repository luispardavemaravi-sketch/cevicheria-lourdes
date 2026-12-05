package pe.cevicherialourdes.caja.domain.model;

import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Dinero;

/** Lo cobrado en una caja por cada metodo (HU-21). Todo metodo aparece, en 0.00 si no hubo cobros. */
public final class VentasPorMetodo {

    private final Map<MetodoPago, Dinero> montos;

    private VentasPorMetodo(Map<MetodoPago, Dinero> montos) {
        EnumMap<MetodoPago, Dinero> completos = new EnumMap<>(MetodoPago.class);
        for (MetodoPago metodo : MetodoPago.values()) {
            completos.put(metodo, montos.getOrDefault(metodo, Dinero.CERO));
        }
        this.montos = Collections.unmodifiableMap(completos);
    }

    public static VentasPorMetodo de(Map<MetodoPago, Dinero> montos) {
        return new VentasPorMetodo(Objects.requireNonNull(montos, "montos"));
    }

    public Dinero de(MetodoPago metodo) {
        return montos.get(metodo);
    }

    public Dinero total() {
        return montos.values().stream().reduce(Dinero.CERO, Dinero::sumar);
    }

    /** En el orden de {@link MetodoPago}. */
    public Map<MetodoPago, Dinero> comoMapa() {
        return montos;
    }

    @Override
    public boolean equals(Object o) {
        return o instanceof VentasPorMetodo otra && montos.equals(otra.montos);
    }

    @Override
    public int hashCode() {
        return montos.hashCode();
    }

    @Override
    public String toString() {
        return montos.toString();
    }
}
