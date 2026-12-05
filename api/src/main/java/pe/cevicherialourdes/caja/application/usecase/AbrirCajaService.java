package pe.cevicherialourdes.caja.application.usecase;

import java.time.Clock;
import java.time.LocalDate;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.port.in.AbrirCajaUseCase;
import pe.cevicherialourdes.caja.domain.port.out.CajaRepositorio;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@Service
public class AbrirCajaService implements AbrirCajaUseCase {

    private static final Logger log = LoggerFactory.getLogger(AbrirCajaService.class);

    private final CajaRepositorio cajas;
    private final Clock clock;

    public AbrirCajaService(CajaRepositorio cajas, Clock clock) {
        this.cajas = cajas;
        this.clock = clock;
    }

    @Override
    @Transactional
    public Caja abrir(Dinero montoInicial, Long abiertaPor) {
        LocalDate hoy = LocalDate.now(clock);
        Caja nueva = Caja.abrir(hoy, montoInicial, abiertaPor, clock.instant());
        cajas.buscarPorFecha(hoy).ifPresent(existente -> {
            throw existente.yaExiste();
        });
        Caja guardada = cajas.guardarNueva(nueva);
        log.info("Caja {} abierta para {} con S/ {}", guardada.getId(), hoy, montoInicial);
        return guardada;
    }
}
