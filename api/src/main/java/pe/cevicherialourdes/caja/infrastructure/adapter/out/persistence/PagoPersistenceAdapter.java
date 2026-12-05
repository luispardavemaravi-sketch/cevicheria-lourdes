package pe.cevicherialourdes.caja.infrastructure.adapter.out.persistence;

import org.springframework.stereotype.Component;

import pe.cevicherialourdes.caja.domain.model.Pago;
import pe.cevicherialourdes.caja.domain.port.out.PagoRepositorio;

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
}
