package pe.cevicherialourdes.gastos.domain.model;

/** Cada categoria pertenece a un solo tipo, asi el tipo se deduce de la categoria (CHECK ck_gasto_categoria). */
public enum CategoriaGasto {
    PESCADO_MARISCOS(TipoGasto.DIARIO),
    POTA(TipoGasto.DIARIO),
    VERDURAS(TipoGasto.DIARIO),
    ABARROTES(TipoGasto.DIARIO),
    BEBIDAS(TipoGasto.DIARIO),
    OTROS(TipoGasto.DIARIO),
    LOCAL(TipoGasto.FIJO),
    LUZ(TipoGasto.FIJO),
    AGUA(TipoGasto.FIJO),
    GAS(TipoGasto.FIJO),
    OTROS_FIJOS(TipoGasto.FIJO);

    private final TipoGasto tipo;

    CategoriaGasto(TipoGasto tipo) {
        this.tipo = tipo;
    }

    public TipoGasto tipo() {
        return tipo;
    }
}
