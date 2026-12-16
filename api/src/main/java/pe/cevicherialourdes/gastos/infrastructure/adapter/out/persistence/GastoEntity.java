package pe.cevicherialourdes.gastos.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import pe.cevicherialourdes.gastos.domain.model.CategoriaGasto;
import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.model.TipoGasto;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@Entity
@Table(name = "gasto")
public class GastoEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 6)
    private TipoGasto tipo;

    private LocalDate fecha;

    /** YYYY-MM. */
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(nullable = false, length = 7)
    private String mes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private CategoriaGasto categoria;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal monto;

    @Column(length = 120)
    private String nota;

    @Column(name = "registrado_por")
    private Long registradoPor;

    @Column(name = "registrado_en")
    private Instant registradoEn;

    @Column(nullable = false)
    private boolean anulado;

    @Column(name = "motivo_anulacion", length = 120)
    private String motivoAnulacion;

    @Column(name = "anulado_por")
    private Long anuladoPor;

    @Column(name = "anulado_en")
    private Instant anuladoEn;

    protected GastoEntity() {
    }

    static GastoEntity desde(Gasto g) {
        GastoEntity e = new GastoEntity();
        e.id = g.getId();
        e.tipo = g.getTipo();
        e.fecha = g.getFecha();
        e.mes = g.getMes().toString();
        e.categoria = g.getCategoria();
        e.monto = g.getMonto().monto();
        e.nota = g.getNota();
        e.registradoPor = g.getRegistradoPor();
        e.registradoEn = g.getRegistradoEn();
        e.anulado = g.isAnulado();
        if (g.getAnulacion() != null) {
            e.motivoAnulacion = g.getAnulacion().motivo();
            e.anuladoPor = g.getAnulacion().por();
            e.anuladoEn = g.getAnulacion().en();
        }
        return e;
    }

    Gasto aDominio() {
        Gasto.Anulacion anulacion = anulado
                ? new Gasto.Anulacion(anuladoPor, anuladoEn, motivoAnulacion)
                : null;
        return Gasto.reconstituir(id, categoria, Dinero.de(monto), fecha, YearMonth.parse(mes), nota, registradoPor,
                registradoEn, anulacion);
    }
}
