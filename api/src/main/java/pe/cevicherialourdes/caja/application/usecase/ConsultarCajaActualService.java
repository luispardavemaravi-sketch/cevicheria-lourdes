package pe.cevicherialourdes.caja.application.usecase;

import java.time.Clock;
import java.time.LocalDate;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.VentasPorMetodo;
import pe.cevicherialourdes.caja.domain.port.in.ConsultarCajaActualUseCase;
import pe.cevicherialourdes.caja.domain.port.out.CajaRepositorio;
import pe.cevicherialourdes.caja.domain.port.out.PagoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

/** Consulta la caja ABIERTA del dia operativo actual de Lima (B-03). */
@Service
public class ConsultarCajaActualService implements ConsultarCajaActualUseCase {

    private final CajaRepositorio cajas;
    private final PagoRepositorio pagos;
    private final Clock clock;

    public ConsultarCajaActualService(CajaRepositorio cajas, PagoRepositorio pagos, Clock clock) {
        this.cajas = cajas;
        this.pagos = pagos;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public CajaActual actual() {
        LocalDate hoy = LocalDate.now(clock);
        Caja caja = cajas.buscarPorFecha(hoy)
                .filter(Caja::estaAbierta)
                .orElseThrow(() -> new RecursoNoEncontradoException("CAJA_NO_ABIERTA",
                        "No hay caja abierta para el " + hoy));
        VentasPorMetodo ventas = pagos.ventasDeCaja(caja.getId());
        return new CajaActual(caja, ventas, caja.efectivoEsperado(ventas));
    }
}
