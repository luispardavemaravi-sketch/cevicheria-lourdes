package pe.cevicherialourdes.caja.application.usecase;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.CuentaPorCobrar;
import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.Pago;
import pe.cevicherialourdes.caja.domain.port.in.CobrarCuentaUseCase;
import pe.cevicherialourdes.caja.domain.port.out.CajaRepositorio;
import pe.cevicherialourdes.caja.domain.port.out.CuentasPorCobrar;
import pe.cevicherialourdes.caja.domain.port.out.PagoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Una sola transaccion: caja abierta -> cuenta por cobrar -> pago (dominio) -> cuenta PAGADA con la version leida
 * -> pago guardado. Si dos cobros de la misma cuenta corren a la vez, el segundo falla al marcarla pagada (409) y
 * no deja pago.
 */
@Service
public class CobrarCuentaService implements CobrarCuentaUseCase {

    private static final Logger log = LoggerFactory.getLogger(CobrarCuentaService.class);

    private final CajaRepositorio cajas;
    private final CuentasPorCobrar cuentas;
    private final PagoRepositorio pagos;
    private final Clock clock;

    public CobrarCuentaService(CajaRepositorio cajas, CuentasPorCobrar cuentas, PagoRepositorio pagos, Clock clock) {
        this.cajas = cajas;
        this.cuentas = cuentas;
        this.pagos = pagos;
        this.clock = clock;
    }

    @Override
    @Transactional
    public CobroRegistrado cobrar(Long cuentaId, MetodoPago metodo, Dinero recibido, String nroOperacion,
                                  Long cobradoPor) {
        Instant ahora = clock.instant();
        LocalDate hoy = LocalDate.now(clock);
        // Bloqueo compartido: un cierre simultaneo espera a este cobro (o este cobro ve la caja ya cerrada).
        Caja caja = cajas.buscarPorFechaParaCobrar(hoy).filter(Caja::estaAbierta)
                .orElseThrow(() -> new ConflictoNegocioException("CAJA_NO_ABIERTA",
                        "No hay caja abierta hoy (" + hoy + "): abre la caja antes de cobrar (RN-11)"));
        CuentaPorCobrar cuenta = cuentas.buscar(cuentaId);
        Pago pago = Pago.registrar(cuenta, caja.getId(), metodo, recibido, nroOperacion, cobradoPor, ahora);
        cuentas.marcarPagada(cuenta, ahora);
        Pago guardado = pagos.guardar(pago);
        log.info("Cuenta {} cobrada: S/ {} en {} (caja {})", cuentaId, pago.getMonto(), metodo, caja.getId());
        return new CobroRegistrado(guardado, cuenta);
    }
}
