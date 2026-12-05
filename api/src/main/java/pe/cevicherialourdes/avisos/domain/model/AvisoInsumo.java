package pe.cevicherialourdes.avisos.domain.model;

import java.time.Instant;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/**
 * HU-28: aviso del mozo a cocina de que falta un insumo. RN-15: mientras haya uno no LISTO del mismo insumo no se
 * crea otro (lo garantiza el caso de uso y el indice unico parcial {@code ux_aviso_pendiente}). RN-19: si el nuevo
 * trae MAYOR prioridad, se escala el existente ({@link #escalarA}).
 */
public final class AvisoInsumo {

    private final Long id;
    private final Long insumoId;
    private final String insumoNombre;
    private final Long creadoPor;
    private Prioridad prioridad;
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

    /**
     * RN-19: un aviso repetido del mismo insumo solo cuenta si sube la prioridad; igual o menor -> 409
     * AVISO_YA_PENDIENTE (RN-15). El estado (PENDIENTE o PREPARANDO) y las fechas no cambian.
     */
    public void escalarA(Prioridad nueva) {
        Objects.requireNonNull(nueva, "nueva");
        if (estado == EstadoAviso.LISTO) {
            throw new IllegalStateException("Un aviso LISTO no se escala: se crea uno nuevo");
        }
        if (!nueva.esMayorQue(prioridad)) {
            throw new ConflictoNegocioException("AVISO_YA_PENDIENTE", "Ya hay un aviso " + prioridad + " de '"
                    + insumoNombre + "' que cocina no termino (RN-15); solo se puede subir la prioridad (RN-19)");
        }
        prioridad = nueva;
    }

    /**
     * HU-29: cocina avanza el aviso un paso: PENDIENTE -> PREPARANDO -> LISTO. Saltar (PENDIENTE -> LISTO),
     * retroceder o repetir el estado actual -> 409 AVISO_TRANSICION_INVALIDA. Al llegar a LISTO el insumo
     * queda libre para un aviso nuevo (RN-15).
     */
    public void avanzarA(EstadoAviso destino, Instant ahora) {
        Objects.requireNonNull(destino, "destino");
        Objects.requireNonNull(ahora, "ahora");
        if (destino != estado.siguiente()) {
            throw new ConflictoNegocioException("AVISO_TRANSICION_INVALIDA", "El aviso " + id + " esta " + estado
                    + (estado.siguiente() == null ? " y ya no cambia" : "; solo puede pasar a " + estado.siguiente()));
        }
        estado = destino;
        if (destino == EstadoAviso.PREPARANDO) {
            preparandoEn = ahora;
        } else {
            listoEn = ahora;
        }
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
