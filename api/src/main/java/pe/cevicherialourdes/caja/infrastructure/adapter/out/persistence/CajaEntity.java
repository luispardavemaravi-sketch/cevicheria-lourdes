package pe.cevicherialourdes.caja.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.EstadoCaja;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@Entity
@Table(name = "caja")
public class CajaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private LocalDate fecha;

    @Column(name = "monto_inicial", nullable = false, precision = 10, scale = 2)
    private BigDecimal montoInicial;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private EstadoCaja estado;

    @Column(name = "efectivo_contado", precision = 10, scale = 2)
    private BigDecimal efectivoContado;

    @Column(precision = 10, scale = 2)
    private BigDecimal diferencia;

    @Column(length = 200)
    private String observacion;

    @Column(name = "abierta_por")
    private Long abiertaPor;

    @Column(name = "cerrada_por")
    private Long cerradaPor;

    @Column(name = "abierta_en", nullable = false)
    private Instant abiertaEn;

    @Column(name = "cerrada_en")
    private Instant cerradaEn;

    protected CajaEntity() {
    }

    static CajaEntity nueva(Caja caja) {
        CajaEntity e = new CajaEntity();
        e.fecha = caja.getFecha();
        e.montoInicial = caja.getMontoInicial().monto();
        e.estado = caja.getEstado();
        e.abiertaPor = caja.getAbiertaPor();
        e.abiertaEn = caja.getAbiertaEn();
        e.cerradaPor = caja.getCerradaPor();
        e.cerradaEn = caja.getCerradaEn();
        return e;
    }

    /** HU-21: solo cambia lo del cierre; fecha, sencillo y apertura no se tocan. */
    void registrarCierre(Caja caja) {
        estado = caja.getEstado();
        efectivoContado = caja.getEfectivoContado() == null ? null : caja.getEfectivoContado().monto();
        diferencia = caja.getDiferencia() == null ? null : caja.getDiferencia().monto();
        observacion = caja.getObservacion();
        cerradaPor = caja.getCerradaPor();
        cerradaEn = caja.getCerradaEn();
    }

    Caja aDominio() {
        return Caja.reconstituir(id, fecha, Dinero.de(montoInicial), estado, abiertaPor, abiertaEn, cerradaPor,
                cerradaEn, efectivoContado == null ? null : Dinero.de(efectivoContado),
                diferencia == null ? null : Dinero.de(diferencia), observacion);
    }
}
