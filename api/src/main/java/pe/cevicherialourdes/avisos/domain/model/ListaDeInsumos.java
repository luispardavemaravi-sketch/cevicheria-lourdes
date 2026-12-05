package pe.cevicherialourdes.avisos.domain.model;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/**
 * HU-30: ADMIN reemplaza la lista completa de insumos de una vez (PUT /insumos).
 * <ul>
 *   <li>Debe traer TODOS los existentes por id; si falta alguno -> 422 INSUMOS_INCOMPLETOS (nunca se borra:
 *       desactivar es {@code activo = false}).</li>
 *   <li>Id que no existe -> 422 INSUMO_NO_ENCONTRADO; id repetido -> 422 INSUMO_REPETIDO.</li>
 *   <li>Nombres unicos sin distinguir mayusculas -> 409 INSUMO_DUPLICADO.</li>
 *   <li>El orden es la posicion en la lista (1..n); lo calcula el backend.</li>
 *   <li>Desactivar un insumo con un aviso no LISTO esta permitido: el aviso no se toca.</li>
 * </ul>
 */
public final class ListaDeInsumos {

    public static final int MAXIMO = 100;

    private ListaDeInsumos() {
    }

    public static List<Insumo> reemplazar(List<Insumo> actuales, List<InsumoSolicitado> solicitados) {
        if (solicitados == null || solicitados.isEmpty()) {
            throw new ReglaNegocioException("INSUMOS_INCOMPLETOS", "La lista de insumos no puede venir vacia");
        }
        if (solicitados.size() > MAXIMO) {
            throw new ReglaNegocioException("DEMASIADOS_INSUMOS", "Se admiten como maximo " + MAXIMO + " insumos");
        }
        Map<Long, Insumo> porId = actuales.stream().collect(Collectors.toMap(Insumo::getId, Function.identity()));

        Set<Long> vistos = new HashSet<>();
        for (InsumoSolicitado s : solicitados) {
            if (s.id() == null) {
                continue;
            }
            if (!porId.containsKey(s.id())) {
                throw new ReglaNegocioException("INSUMO_NO_ENCONTRADO", "El insumo " + s.id() + " no existe");
            }
            if (!vistos.add(s.id())) {
                throw new ReglaNegocioException("INSUMO_REPETIDO", "El insumo " + s.id() + " esta dos veces");
            }
        }
        List<Long> faltan = actuales.stream().map(Insumo::getId).filter(id -> !vistos.contains(id)).sorted().toList();
        if (!faltan.isEmpty()) {
            throw new ReglaNegocioException("INSUMOS_INCOMPLETOS",
                    "Faltan insumos existentes en la lista (para quitar uno, desactivalo): " + faltan);
        }

        List<Insumo> resultado = new ArrayList<>(solicitados.size());
        Map<String, String> nombres = new HashMap<>();
        for (int i = 0; i < solicitados.size(); i++) {
            InsumoSolicitado s = solicitados.get(i);
            Insumo insumo = s.id() == null ? Insumo.nuevo(s.nombre(), i + 1, s.activo())
                    : porId.get(s.id()).con(s.nombre(), i + 1, s.activo());
            String previo = nombres.putIfAbsent(insumo.getNombre().toLowerCase(Locale.ROOT), insumo.getNombre());
            if (previo != null) {
                throw new ConflictoNegocioException("INSUMO_DUPLICADO",
                        "El nombre '" + insumo.getNombre() + "' esta repetido (no se distinguen mayusculas)");
            }
            resultado.add(insumo);
        }
        return resultado;
    }
}
