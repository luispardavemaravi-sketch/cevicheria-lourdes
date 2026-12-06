package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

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
import jakarta.persistence.Version;
import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@Entity
@Table(name = "cuenta")
class CuentaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private TipoCuenta tipo;

    @Column(name = "mesa_numero")
    private Short mesaNumero;

    @Column(name = "cliente_nombre", length = 30)
    private String clienteNombre;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private EstadoCuenta estado;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal total;

    @Column(name = "abierta_en", nullable = false)
    private Instant abiertaEn;

    @Column(name = "pagada_en")
    private Instant pagadaEn;

    @Column(name = "anulada_por")
    private Long anuladaPor;

    @Column(name = "anulada_en")
    private Instant anuladaEn;

    @Column(name = "motivo_anulacion", length = 200)
    private String motivoAnulacion;

    /** Regla 11: bloqueo optimista; dos cobros (o un cobro y un pedido nuevo) simultaneos no se pisan. */
    @Version
    @Column(nullable = false)
    private Long version;

    protected CuentaEntity() {
    }

    static CuentaEntity desde(Cuenta c) {
        CuentaEntity e = new CuentaEntity();
        e.id = c.getId();
        e.tipo = c.getTipo();
        e.mesaNumero = c.getMesa() == null ? null : (short) c.getMesa().valor();
        e.clienteNombre = c.getClienteNombre();
        e.estado = c.getEstado();
        e.total = c.getTotal().monto();
        e.abiertaEn = c.getAbiertaEn();
        e.pagadaEn = c.getPagadaEn();
        if (c.getAnulacion() != null) {
            e.anuladaPor = c.getAnulacion().por();
            e.anuladaEn = c.getAnulacion().en();
            e.motivoAnulacion = c.getAnulacion().motivo();
        }
        e.version = c.getVersion();
        return e;
    }

    Cuenta aDominio() {
        return Cuenta.reconstituir(id, tipo, mesaNumero == null ? null : new NumeroMesa(mesaNumero), clienteNombre,
                estado, Dinero.de(total), abiertaEn, pagadaEn,
                anuladaEn == null ? null : new Cuenta.Anulacion(anuladaPor, anuladaEn, motivoAnulacion), version);
    }
}
