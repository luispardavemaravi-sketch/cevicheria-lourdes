package pe.cevicherialourdes.cocina.domain.model;

import java.time.LocalDate;

import pe.cevicherialourdes.shared.domain.model.Pagina;

/** HU-17: la pagina de platos y los totales del dia operativo (RN-14), sobre todos los platos. */
public record PorcionesDelDia(LocalDate fecha, Pagina<PorcionesPlato> platos, long totalVendidas,
                              long totalPendientes) {

    public long totalPreparadas() {
        return totalVendidas - totalPendientes;
    }
}
