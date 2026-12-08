package pe.cevicherialourdes.shared.domain.model;

/**
 * Pagina pedida (base 0). El tamano se acota a [1, 100]: ningun listado devuelve todo de golpe. La pagina se acota a
 * {@link #PAGINA_MAXIMA} para que el desplazamiento (pagina x tamano) quepa siempre en un {@code int}: una pagina
 * enorme en la URL devuelve una pagina vacia, nunca un 500.
 */
public record Paginacion(int pagina, int tamano) {

    public static final int TAMANO_MAXIMO = 100;
    public static final int PAGINA_MAXIMA = Integer.MAX_VALUE / TAMANO_MAXIMO;

    public Paginacion {
        pagina = Math.min(Math.max(pagina, 0), PAGINA_MAXIMA);
        tamano = Math.min(Math.max(tamano, 1), TAMANO_MAXIMO);
    }
}
