package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import pe.cevicherialourdes.avisos.domain.model.Insumo;

@Entity
@Table(name = "insumo")
class InsumoEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 40)
    private String nombre;

    @Column(nullable = false)
    private short orden;

    @Column(nullable = false)
    private boolean activo;

    protected InsumoEntity() {
    }

    static InsumoEntity nueva(Insumo i) {
        InsumoEntity e = new InsumoEntity();
        e.aplicar(i);
        return e;
    }

    void aplicar(Insumo i) {
        nombre = i.getNombre();
        orden = (short) i.getOrden();
        activo = i.isActivo();
    }

    /** Fase 1 de un renombrado: libera el nombre para que otro lo tome (intercambio de nombres en un PUT). */
    void renombrarTemporal() {
        nombre = "~renombrando-" + id;
    }

    Long getId() {
        return id;
    }

    String getNombre() {
        return nombre;
    }

    Insumo aDominio() {
        return Insumo.reconstituir(id, nombre, orden, activo);
    }
}
