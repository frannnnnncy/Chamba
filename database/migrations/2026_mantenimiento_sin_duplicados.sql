-- Mantenimiento: el catálogo de tareas tenía cada tarea dos veces (ids 1-8 y 9-16).
-- Se pasan los registros y asignaciones a la primera copia, se borran las repetidas y se
-- impide que vuelva a pasar. Se puede volver a correr sin problema.
UPDATE mantenimiento_registro r
  JOIN mantenimiento_tareas d ON d.id = r.tarea_id
  JOIN mantenimiento_tareas k ON k.nombre = d.nombre AND k.periodicidad = d.periodicidad AND k.id < d.id
SET r.tarea_id = k.id;

UPDATE mantenimiento_asignaciones a
  JOIN mantenimiento_tareas d ON d.id = a.tarea_id
  JOIN mantenimiento_tareas k ON k.nombre = d.nombre AND k.periodicidad = d.periodicidad AND k.id < d.id
SET a.tarea_id = k.id;

DELETE d FROM mantenimiento_tareas d
  JOIN mantenimiento_tareas k ON k.nombre = d.nombre AND k.periodicidad = d.periodicidad AND k.id < d.id;

ALTER TABLE mantenimiento_tareas ADD UNIQUE KEY IF NOT EXISTS uq_tarea_nombre_periodicidad (nombre, periodicidad);
