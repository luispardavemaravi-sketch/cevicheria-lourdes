package pe.cevicherialourdes.pedidos.domain.model;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Una linea del pedido. El precio unitario se congela al registrarla (RN-02): si despues cambia la carta,
 * la cuenta no cambia.
 * <ul>
 *   <li>HU-09: puede llevar una nota (maximo 80) y acompanamientos quitados, que deben ser del propio plato.
 *       Quitarlos no cambia el precio (RN-01).</li>
 * </ul>
 * {@code descripcion}, {@code requiereCocina}, {@code esTaper} y los nombres de los acompanamientos vienen de la
 * carta al momento de pedir; en la base solo quedan los ids ({@code detalle_sin_acompanamiento}).
 */
public final class DetallePedido {

    public static final int CANTIDAD_MAXIMA = 99;
    public static final int NOTA_MAX = 80;

    private final Long id;
    private final Long productoId;
    private final Long presentacionId;
    private final String descripcion;
    private final int cantidad;
    private final Dinero precioUnitario;
    private final boolean requiereCocina;
    private final boolean esTaper;
    private final String nota;
    private final List<AcompanamientoQuitado> sinAcompanamientos;

    private DetallePedido(Long id, Long productoId, Long presentacionId, String descripcion, int cantidad,
                          Dinero precioUnitario, boolean requiereCocina, boolean esTaper, String nota,
                          List<AcompanamientoQuitado> sinAcompanamientos) {
        this.id = id;
        this.productoId = Objects.requireNonNull(productoId, "productoId");
        this.presentacionId = presentacionId;
        this.descripcion = descripcion;
        this.cantidad = cantidad;
        this.precioUnitario = Objects.requireNonNull(precioUnitario, "precioUnitario");
        this.requiereCocina = requiereCocina;
        this.esTaper = esTaper;
        this.nota = nota;
        this.sinAcompanamientos = sinAcompanamientos == null ? List.of()
                : sinAcompanamientos.stream().sorted(Comparator.comparing(AcompanamientoQuitado::nombre)).toList();
    }

    public static DetallePedido nuevo(ProductoVendible producto, int cantidad) {
        return nuevo(producto, cantidad, null, List.of());
    }

    /**
     * @param nota               null o en blanco = sin nota
     * @param sinAcompanamientos ids de acompanamientos del plato que se quitan; null = ninguno
     */
    public static DetallePedido nuevo(ProductoVendible producto, int cantidad, String nota,
                                      List<Long> sinAcompanamientos) {
        Objects.requireNonNull(producto, "producto");
        if (!producto.enCarta()) {
            throw new ReglaNegocioException("PRODUCTO_NO_DISPONIBLE",
                    "'" + producto.descripcion() + "' ya no esta en la carta");
        }
        if (producto.agotado()) {
            throw new ReglaNegocioException("PRODUCTO_AGOTADO", "'" + producto.descripcion() + "' esta agotado");
        }
        if (cantidad < 1 || cantidad > CANTIDAD_MAXIMA) {
            throw new ReglaNegocioException("CANTIDAD_INVALIDA",
                    "La cantidad debe estar entre 1 y " + CANTIDAD_MAXIMA);
        }
        return new DetallePedido(null, producto.productoId(), producto.presentacionId(), producto.descripcion(),
                cantidad, producto.precio(), producto.requiereCocina(), producto.esTaper(), normalizarNota(nota),
                quitados(producto, sinAcompanamientos));
    }

    public static DetallePedido reconstituir(Long id, Long productoId, Long presentacionId, String descripcion,
                                             int cantidad, Dinero precioUnitario, boolean requiereCocina,
                                             boolean esTaper) {
        return reconstituir(id, productoId, presentacionId, descripcion, cantidad, precioUnitario, requiereCocina,
                esTaper, null, List.of());
    }

    public static DetallePedido reconstituir(Long id, Long productoId, Long presentacionId, String descripcion,
                                             int cantidad, Dinero precioUnitario, boolean requiereCocina,
                                             boolean esTaper, String nota,
                                             List<AcompanamientoQuitado> sinAcompanamientos) {
        return new DetallePedido(Objects.requireNonNull(id, "id"), productoId, presentacionId, descripcion, cantidad,
                precioUnitario, requiereCocina, esTaper, nota, sinAcompanamientos);
    }

    /** Recorta y colapsa espacios; en blanco = sin nota. */
    static String normalizarNota(String nota) {
        if (nota == null) {
            return null;
        }
        String limpia = nota.strip().replaceAll("\\s+", " ");
        if (limpia.isEmpty()) {
            return null;
        }
        if (limpia.length() > NOTA_MAX) {
            throw new ReglaNegocioException("NOTA_INVALIDA", "La nota admite como maximo " + NOTA_MAX + " caracteres");
        }
        return limpia;
    }

    private static List<AcompanamientoQuitado> quitados(ProductoVendible producto, List<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return List.of();
        }
        Set<Long> vistos = new HashSet<>();
        List<AcompanamientoQuitado> quitados = new ArrayList<>(ids.size());
        for (Long id : ids) {
            String nombre = id == null ? null : producto.acompanamientos().get(id);
            if (nombre == null) {
                throw new ReglaNegocioException("ACOMPANAMIENTO_NO_PERTENECE",
                        "El acompanamiento " + id + " no es parte de '" + producto.descripcion() + "'");
            }
            if (!vistos.add(id)) {
                throw new ReglaNegocioException("ACOMPANAMIENTO_DUPLICADO",
                        "El acompanamiento '" + nombre + "' esta repetido");
            }
            quitados.add(new AcompanamientoQuitado(id, nombre));
        }
        return quitados;
    }

    /** precio unitario x cantidad. RN-01: quitar acompanamientos no lo cambia. */
    public Dinero importe() {
        return precioUnitario.multiplicar(cantidad);
    }

    public Long getId() {
        return id;
    }

    public Long getProductoId() {
        return productoId;
    }

    public Long getPresentacionId() {
        return presentacionId;
    }

    public String getDescripcion() {
        return descripcion;
    }

    public int getCantidad() {
        return cantidad;
    }

    public Dinero getPrecioUnitario() {
        return precioUnitario;
    }

    /** RN-06: bebidas y taper no van a la cola de cocina. */
    public boolean requiereCocina() {
        return requiereCocina;
    }

    public boolean esTaper() {
        return esTaper;
    }

    /** null si no hay nota. */
    public String getNota() {
        return nota;
    }

    /** Ordenados por nombre. */
    public List<AcompanamientoQuitado> getSinAcompanamientos() {
        return sinAcompanamientos;
    }
}
