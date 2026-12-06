package pe.cevicherialourdes.cocina.infrastructure.adapter.in.web;

import java.time.LocalDate;

import pe.cevicherialourdes.cocina.domain.model.PorcionesDelDia;
import pe.cevicherialourdes.cocina.domain.model.PorcionesPlato;
import pe.cevicherialourdes.shared.infrastructure.adapter.in.web.PaginaResponse;

/** HU-17. {@code fecha}: dia operativo de Lima. Los totales son de todos los platos, no solo de la pagina. */
public record PorcionesResponse(LocalDate fecha, long totalVendidas, long totalPreparadas, long totalPendientes,
                                PaginaResponse<Plato> platos) {

    public record Plato(Long productoId, String plato, long vendidas, long preparadas, long pendientes) {

        static Plato de(PorcionesPlato p) {
            return new Plato(p.productoId(), p.plato(), p.vendidas(), p.preparadas(), p.pendientes());
        }
    }

    static PorcionesResponse de(PorcionesDelDia d) {
        return new PorcionesResponse(d.fecha(), d.totalVendidas(), d.totalPreparadas(), d.totalPendientes(),
                PaginaResponse.de(d.platos(), Plato::de));
    }
}
