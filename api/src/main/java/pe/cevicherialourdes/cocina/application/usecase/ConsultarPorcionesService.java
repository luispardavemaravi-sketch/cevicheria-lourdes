package pe.cevicherialourdes.cocina.application.usecase;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.cocina.domain.model.PorcionesDelDia;
import pe.cevicherialourdes.cocina.domain.port.in.ConsultarPorcionesUseCase;
import pe.cevicherialourdes.cocina.domain.port.out.PorcionesCocina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/** El dia sale del Clock, que esta en America/Lima (RN-14): [00:00, 24:00) de hoy en Lima. */
@Service
public class ConsultarPorcionesService implements ConsultarPorcionesUseCase {

    private final PorcionesCocina porciones;
    private final Clock clock;

    public ConsultarPorcionesService(PorcionesCocina porciones, Clock clock) {
        this.porciones = porciones;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public PorcionesDelDia delDia(Paginacion paginacion) {
        LocalDate hoy = LocalDate.now(clock);
        Instant desde = hoy.atStartOfDay(clock.getZone()).toInstant();
        Instant hasta = hoy.plusDays(1).atStartOfDay(clock.getZone()).toInstant();
        var totales = porciones.totales(desde, hasta);
        return new PorcionesDelDia(hoy, porciones.porPlato(desde, hasta, paginacion), totales.vendidas(),
                totales.pendientes());
    }
}
