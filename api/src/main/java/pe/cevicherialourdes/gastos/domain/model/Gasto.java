package pe.cevicherialourdes.gastos.domain.model;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/** Un gasto registrado: inmutable. La fecha y el mes los pone el backend (Clock, RN-14); quien, el JWT. */
public final class Gasto {

    public static final int NOTA_MAX = 120;

    private final Long id;
    private final TipoGasto tipo;
    private final CategoriaGasto categoria;
    private final Dinero monto;
    private final LocalDate fecha;
    private final YearMonth mes;
    private final String nota;
    private final Long registradoPor;
    private final Instant registradoEn;

    private Gasto(Long id, CategoriaGasto categoria, Dinero monto, LocalDate fecha, YearMonth mes, String nota,
                  Long registradoPor, Instant registradoEn) {
        this.id = id;
        this.categoria = Objects.requireNonNull(categoria, "categoria");
        this.tipo = categoria.tipo();
        this.monto = Objects.requireNonNull(monto, "monto");
        this.fecha = fecha;
        this.mes = Objects.requireNonNull(mes, "mes");
        this.nota = nota;
        this.registradoPor = Objects.requireNonNull(registradoPor, "registradoPor");
        this.registradoEn = Objects.requireNonNull(registradoEn, "registradoEn");
    }

    /** HU-22: gasto del dia operativo {@code hoy}. */
    public static Gasto diario(CategoriaGasto categoria, Dinero monto, String nota, LocalDate hoy, Long por,
                               Instant ahora) {
        Objects.requireNonNull(categoria, "categoria");
        if (categoria.tipo() != TipoGasto.DIARIO) {
            throw new ReglaNegocioException("CATEGORIA_NO_ES_DIARIA",
                    "La categoria " + categoria + " no es de gasto diario");
        }
        Objects.requireNonNull(hoy, "hoy");
        return new Gasto(null, categoria, montoValido(monto), hoy, YearMonth.from(hoy), notaValida(nota), por,
                ahora);
    }

    /** HU-23: gasto fijo del mes {@code mes} (sin fecha). */
    public static Gasto fijo(CategoriaGasto categoria, Dinero monto, String nota, YearMonth mes, Long por,
                             Instant ahora) {
        Objects.requireNonNull(categoria, "categoria");
        if (categoria.tipo() != TipoGasto.FIJO) {
            throw new ReglaNegocioException("CATEGORIA_NO_ES_FIJA",
                    "La categoria " + categoria + " no es de gasto fijo");
        }
        return new Gasto(null, categoria, montoValido(monto), null, Objects.requireNonNull(mes, "mes"),
                notaValida(nota), por, ahora);
    }

    /** HU-22 / HU-23: el tipo lo decide la categoria; la fecha y el mes salen de {@code hoy} (Clock). */
    public static Gasto registrar(CategoriaGasto categoria, Dinero monto, String nota, LocalDate hoy, Long por,
                                  Instant ahora) {
        Objects.requireNonNull(categoria, "categoria");
        return categoria.tipo() == TipoGasto.DIARIO
                ? diario(categoria, monto, nota, hoy, por, ahora)
                : fijo(categoria, monto, nota, YearMonth.from(hoy), por, ahora);
    }

    public static Gasto reconstituir(Long id, CategoriaGasto categoria, Dinero monto, LocalDate fecha, YearMonth mes,
                                     String nota, Long registradoPor, Instant registradoEn) {
        return new Gasto(Objects.requireNonNull(id, "id"), categoria, monto, fecha, mes, nota, registradoPor,
                registradoEn);
    }

    private static Dinero montoValido(Dinero monto) {
        if (monto == null || !monto.esPositivo()) {
            throw new ReglaNegocioException("MONTO_INVALIDO", "El monto del gasto debe ser mayor que 0");
        }
        return monto;
    }

    /** Sin espacios de mas; vacia = sin nota. */
    private static String notaValida(String nota) {
        if (nota == null || nota.isBlank()) {
            return null;
        }
        String limpia = nota.strip().replaceAll("\\s+", " ");
        if (limpia.length() > NOTA_MAX) {
            throw new ReglaNegocioException("NOTA_INVALIDA", "La nota admite como maximo " + NOTA_MAX + " caracteres");
        }
        return limpia;
    }

    public Long getId() {
        return id;
    }

    public TipoGasto getTipo() {
        return tipo;
    }

    public CategoriaGasto getCategoria() {
        return categoria;
    }

    public Dinero getMonto() {
        return monto;
    }

    /** Null en un gasto FIJO. */
    public LocalDate getFecha() {
        return fecha;
    }

    public YearMonth getMes() {
        return mes;
    }

    public String getNota() {
        return nota;
    }

    public Long getRegistradoPor() {
        return registradoPor;
    }

    public Instant getRegistradoEn() {
        return registradoEn;
    }
}
