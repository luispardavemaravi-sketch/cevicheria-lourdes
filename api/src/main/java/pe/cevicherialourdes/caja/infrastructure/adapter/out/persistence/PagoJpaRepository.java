package pe.cevicherialourdes.caja.infrastructure.adapter.out.persistence;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface PagoJpaRepository extends JpaRepository<PagoEntity, Long> {

    /** Usa ix_pago_caja (V1). Una fila por metodo con cobros. */
    @Query("select p.metodo as metodo, sum(p.monto) as monto from PagoEntity p where p.cajaId = :cajaId "
            + "group by p.metodo")
    List<TotalPorMetodo> totalesPorMetodo(Long cajaId);

    interface TotalPorMetodo {
        pe.cevicherialourdes.caja.domain.model.MetodoPago getMetodo();

        java.math.BigDecimal getMonto();
    }
}
