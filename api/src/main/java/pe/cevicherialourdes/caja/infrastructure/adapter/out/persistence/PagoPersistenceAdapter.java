package pe.cevicherialourdes.caja.infrastructure.adapter.out.persistence;

import java.util.EnumMap;
import java.util.Map;

import org.springframework.stereotype.Component;

import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.Pago;
import pe.cevicherialourdes.caja.domain.model.VentasPorMetodo;
import pe.cevicherialourdes.caja.domain.port.out.PagoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@Component
public class PagoPersistenceAdapter implements PagoRepositorio {

    private final PagoJpaRepository jpa;

    public PagoPersistenceAdapter(PagoJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Pago guardar(Pago pago) {
        return jpa.saveAndFlush(PagoEntity.nuevo(pago)).aDominio();
    }

    @Override
    public VentasPorMetodo ventasDeCaja(Long cajaId) {
        Map<MetodoPago, Dinero> montos = new EnumMap<>(MetodoPago.class);
        jpa.totalesPorMetodo(cajaId).forEach(t -> montos.put(t.getMetodo(), Dinero.de(t.getMonto())));
        return VentasPorMetodo.de(montos);
    }
}
