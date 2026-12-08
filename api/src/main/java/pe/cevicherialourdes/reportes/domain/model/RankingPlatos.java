package pe.cevicherialourdes.reportes.domain.model;

import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Pagina;

/** HU-26: el rango consultado y una pagina del ranking. */
public record RankingPlatos(RangoFechas rango, Pagina<PlatoVendido> platos) {

    public RankingPlatos {
        Objects.requireNonNull(rango, "rango");
        Objects.requireNonNull(platos, "platos");
    }
}
