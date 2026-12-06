package pe.cevicherialourdes.caja.domain.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * HU-21 (RN-11): las cuentas abiertas que impiden cerrar la caja. {@code primeras}: las mas antiguas, como mucho
 * {@link #LIMITE}; {@code total}: cuantas hay en total.
 */
public record CuentasSinCobrar(long total, List<CuentaSinCobrar> primeras) {

    public static final int LIMITE = 50;
    public static final CuentasSinCobrar NINGUNA = new CuentasSinCobrar(0, List.of());

    public CuentasSinCobrar {
        primeras = List.copyOf(primeras);
    }

    public boolean hayAlguna() {
        return total > 0;
    }

    /** @param mesa null en PARA_LLEVAR; @param cliente null en MESA; @param creadaEn cuando se abrio */
    public record CuentaSinCobrar(Long id, String tipo, Integer mesa, String cliente, BigDecimal total,
                                  Instant creadaEn) {
    }
}
