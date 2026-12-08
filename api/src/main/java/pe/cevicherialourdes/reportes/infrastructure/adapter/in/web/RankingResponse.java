package pe.cevicherialourdes.reportes.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.LocalDate;

import pe.cevicherialourdes.reportes.domain.model.PlatoVendido;
import pe.cevicherialourdes.reportes.domain.model.RankingPlatos;
import pe.cevicherialourdes.shared.infrastructure.adapter.in.web.PaginaResponse;

/** HU-26. {@code desde} y {@code hasta}: el rango aplicado (con los valores por defecto ya resueltos). */
public record RankingResponse(LocalDate desde, LocalDate hasta, PaginaResponse<PlatoResponse> platos) {

    public record PlatoResponse(int posicion, Long productoId, String nombre, long cantidad, BigDecimal importe) {

        static PlatoResponse de(PlatoVendido p) {
            return new PlatoResponse(p.posicion(), p.productoId(), p.nombre(), p.cantidad(), p.importe().monto());
        }
    }

    static RankingResponse de(RankingPlatos r) {
        return new RankingResponse(r.rango().desde(), r.rango().hasta(),
                PaginaResponse.de(r.platos(), PlatoResponse::de));
    }
}
