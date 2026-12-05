package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;

@Entity
@Table(name = "aviso_insumo")
class AvisoInsumoEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Solo el id: el nombre lo pone el adaptador al leer. */
    @Column(name = "insumo_id", nullable = false)
    private Long insumoId;

    @Column(name = "creado_por", nullable = false)
    private Long creadoPor;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 8)
    private Prioridad prioridad;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private EstadoAviso estado;

    @Column(name = "creado_en", nullable = false)
    private Instant creadoEn;

    @Column(name = "preparando_en")
    private Instant preparandoEn;

    @Column(name = "listo_en")
    private Instant listoEn;

    protected AvisoInsumoEntity() {
    }

    static AvisoInsumoEntity desde(AvisoInsumo a) {
        AvisoInsumoEntity e = new AvisoInsumoEntity();
        e.id = a.getId();
        e.insumoId = a.getInsumoId();
        e.creadoPor = a.getCreadoPor();
        e.prioridad = a.getPrioridad();
        e.estado = a.getEstado();
        e.creadoEn = a.getCreadoEn();
        e.preparandoEn = a.getPreparandoEn();
        e.listoEn = a.getListoEn();
        return e;
    }

    Long getInsumoId() {
        return insumoId;
    }

    AvisoInsumo aDominio(String insumoNombre) {
        return AvisoInsumo.reconstituir(id, insumoId, insumoNombre, creadoPor, prioridad, estado, creadoEn,
                preparandoEn, listoEn);
    }
}
