package pe.cevicherialourdes.caja.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;
import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.Pago;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@Entity
@Table(name = "pago")
public class PagoEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "cuenta_id", nullable = false)
    private Long cuentaId;

    @Column(name = "caja_id", nullable = false)
    private Long cajaId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private MetodoPago metodo;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal monto;

    @Column(precision = 10, scale = 2)
    private BigDecimal recibido;

    @Column(precision = 10, scale = 2)
    private BigDecimal vuelto;

    @Column(name = "nro_operacion", length = 20)
    private String nroOperacion;

    @Column(name = "cobrado_por")
    private Long cobradoPor;

    @Column(name = "registrado_en", nullable = false)
    private Instant registradoEn;

    protected PagoEntity() {
    }

    static PagoEntity nuevo(Pago p) {
        PagoEntity e = new PagoEntity();
        e.cuentaId = p.getCuentaId();
        e.cajaId = p.getCajaId();
        e.metodo = p.getMetodo();
        e.monto = p.getMonto().monto();
        e.recibido = p.getRecibido() == null ? null : p.getRecibido().monto();
        e.vuelto = p.getVuelto() == null ? null : p.getVuelto().monto();
        e.nroOperacion = p.getNroOperacion();
        e.cobradoPor = p.getCobradoPor();
        e.registradoEn = p.getRegistradoEn();
        return e;
    }

    Pago aDominio() {
        return Pago.reconstituir(id, cuentaId, cajaId, metodo, Dinero.de(monto),
                recibido == null ? null : Dinero.de(recibido), vuelto == null ? null : Dinero.de(vuelto),
                nroOperacion, cobradoPor, registradoEn);
    }
}
