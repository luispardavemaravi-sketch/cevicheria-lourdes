package pe.cevicherialourdes.pedidos.domain.model;

/**
 * HU-11: lo que el mozo ve de cada mesa. Lo decide {@link SituacionMesa#estado()}.
 * <ul>
 *   <li>LIBRE: sin cuenta ABIERTA (RN-13).</li>
 *   <li>OCUPADA: con cuenta ABIERTA y nada esperando que se lleve a la mesa.</li>
 *   <li>PEDIDO_LISTO: con cuenta ABIERTA y al menos un pedido LISTO que aun no se entrega (HU-16).</li>
 * </ul>
 */
public enum EstadoMesa {
    LIBRE,
    OCUPADA,
    PEDIDO_LISTO
}
