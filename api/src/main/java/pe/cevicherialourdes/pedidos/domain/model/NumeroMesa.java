package pe.cevicherialourdes.pedidos.domain.model;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/** RN-13: el local tiene 14 mesas, numeradas del 1 al 14. */
public record NumeroMesa(int valor) {

    public static final int PRIMERA = 1;
    public static final int ULTIMA = 14;

    public NumeroMesa {
        if (valor < PRIMERA || valor > ULTIMA) {
            throw new ReglaNegocioException("MESA_INVALIDA",
                    "La mesa debe estar entre " + PRIMERA + " y " + ULTIMA);
        }
    }

    @Override
    public String toString() {
        return String.valueOf(valor);
    }
}
