package pe.cevicherialourdes.avisos.domain.model;

import java.time.Instant;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/**
 * HU-28: aviso del mozo a cocina de que falta un insumo. RN-15: mientras haya uno no LISTO del mismo insumo no se
 * crea otro (lo garantiza el caso de uso y el indice unico parcial {@code ux_aviso_pendiente}).
 */
public final class AvisoInsumo {

    private final Long id;
    private final Long insumoId;
    private final String insumoNombre;
    private final Long creadoPor;
    private final Prioridad prioridad;
    private EstadoAviso estado;
    private final Instant creadoEn;
    private Instant preparandoEn;
    private Instant listoEn;

    private AvisoInsumo(Long id, Long insumoId, String insumoNombre, Long creadoPor, Prioridad prioridad,
                        EstadoAviso estado, Instant creadoEn, Instant preparandoEn, Instant listoEn) {
        this.id = id;
        this.insumoId = Objects.requireNonNull(insumoId, "insumoId");
        this.insumoNombre = insumoNombre;
        this.creadoPor = Objects.requireNonNull(creadoPor, "creadoPor");
        this.prioridad = Objects.requireNonNull(prioridad, "prioridad");
        this.estado = Objects.requireNonNull(estado, "estado");
        this.creadoEn = Objects.requireNonNull(creadoEn, "creadoEn");
        this.preparandoEn = preparandoEn;
        this.listoEn = listoEn;
    }

    /** Un insumo desactivado (HU-30) ya no se puede avisar: 422 INSUMO_INACTIVO. */
    public static AvisoInsumo nuevo(Insumo insumo, Long creadoPor, Prioridad prioridad, Instant ahora) {
        Objects.requireNonNull(insumo, "insumo");
        if (!insumo.isActivo()) {
            throw new ReglaNegocioException("INSUMO_INACTIVO",
                    "El insumo '" + insumo.getNombre() + "' esta desactivado");
        }
        return new AvisoInsumo(null, insumo.getId(), insumo.getNombre(), creadoPor, prioridad, EstadoAviso.PENDIENTE,
                ahora, null, null);
    }

    public static AvisoInsumo reconstituir(Long id, Long insumoId, String insumoNombre, Long creadoPor,
                                           Prioridad prioridad, EstadoAviso estado, Instant creadoEn,
                                           Instant preparandoEn, Instant listoEn) {
        return new AvisoInsumo(Objects.requireNonNull(id, "id"), insumoId, insumoNombre, creadoPor, prioridad,
                estado, creadoEn, preparandoEn, listoEn);
    }

    public Long getId() {
        return id;
    }

    public Long getInsumoId() {
        return insumoId;
    }

    public String getInsumoNombre() {
        return insumoNombre;
    }

    public Long getCreadoPor() {
        return creadoPor;
    }

    public Prioridad getPrioridad() {
        return prioridad;
    }

    public EstadoAviso getEstado() {
        return estado;
    }

    public Instant getCreadoEn() {
        return creadoEn;
    }

    public Instant getPreparandoEn() {
        return preparandoEn;
    }

    public Instant getListoEn() {
        return listoEn;
    }
}
