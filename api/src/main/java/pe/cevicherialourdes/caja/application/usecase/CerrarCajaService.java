package pe.cevicherialourdes.caja.application.usecase;

import java.time.Clock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.VentasPorMetodo;
import pe.cevicherialourdes.caja.domain.port.in.CerrarCajaUseCase;
import pe.cevicherialourdes.caja.domain.port.out.CajaRepositorio;
import pe.cevicherialourdes.caja.domain.port.out.CuentasPorCobrar;
import pe.cevicherialourdes.caja.domain.port.out.PagoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Una transaccion con la caja bloqueada en exclusiva: los cobros en curso terminan antes (y entran al arqueo) y los
 * que llegan despues la ven CERRADA (409 CAJA_NO_ABIERTA). Las reglas del cierre viven en {@link Caja#cerrar}.
 */
@Service
public class CerrarCajaService implements CerrarCajaUseCase {

    private static final Logger log = LoggerFactory.getLogger(CerrarCajaService.class);

    private final CajaRepositorio cajas;
    private final PagoRepositorio pagos;
    private final CuentasPorCobrar cuentas;
    private final Clock clock;

    public CerrarCajaService(CajaRepositorio cajas, PagoRepositorio pagos, CuentasPorCobrar cuentas, Clock clock) {
        this.cajas = cajas;
        this.pagos = pagos;
        this.cuentas = cuentas;
        this.clock = clock;
    }

    @Override
    @Transactional
    public CajaCerrada cerrar(Long cajaId, Dinero efectivoContado, String observacion, Long cerradaPor) {
        Caja caja = cajas.buscarParaCerrar(cajaId).orElseThrow(() -> new RecursoNoEncontradoException(
                "CAJA_NO_ENCONTRADA", "No existe la caja " + cajaId));
        VentasPorMetodo ventas = pagos.ventasDeCaja(cajaId);
        caja.cerrar(ventas, cuentas.contarAbiertas(), efectivoContado, observacion, cerradaPor, clock.instant());
        Caja cerrada = cajas.guardarCierre(caja);
        log.info("Caja {} ({}) cerrada: ventas {}, diferencia {}", cajaId, cerrada.getFecha(), ventas.total(),
                cerrada.getDiferencia());
        return new CajaCerrada(cerrada, ventas, cerrada.efectivoEsperado(ventas));
    }
}
