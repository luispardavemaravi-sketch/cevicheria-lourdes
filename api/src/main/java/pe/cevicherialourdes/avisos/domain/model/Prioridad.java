package pe.cevicherialourdes.avisos.domain.model;

/** HU-28. El orden de declaracion es el de importancia (RN-19). */
public enum Prioridad {
    NORMAL,
    URGENTE;

    public boolean esMayorQue(Prioridad otra) {
        return compareTo(otra) > 0;
    }
}
