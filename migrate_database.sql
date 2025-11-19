-- Script de migración para agregar los nuevos campos
-- Ejecuta este script si ya tienes la tabla empleos creada

USE nu_empleos;

-- Agregar nuevos campos si no existen
ALTER TABLE empleos 
ADD COLUMN IF NOT EXISTS organizacion VARCHAR(255) AFTER empresa,
ADD COLUMN IF NOT EXISTS duracion VARCHAR(100) AFTER salario,
ADD COLUMN IF NOT EXISTS fecha_limite VARCHAR(50) AFTER duracion,
ADD COLUMN IF NOT EXISTS tipo_asignacion VARCHAR(50) AFTER fecha_limite,
ADD COLUMN IF NOT EXISTS enlace_original VARCHAR(500) AFTER tipo_asignacion,
ADD COLUMN IF NOT EXISTS fecha_scraping DATETIME DEFAULT CURRENT_TIMESTAMP AFTER fecha_publicacion,
ADD COLUMN IF NOT EXISTS id_externo VARCHAR(255) AFTER activo;

-- Agregar índice único para id_externo si no existe
-- Nota: En MySQL, si ya existe la clave única, esto dará error, pero está bien
-- Primero eliminar si existe (si es necesario)
-- ALTER TABLE empleos DROP INDEX IF EXISTS unique_id_externo;

-- Agregar índice único para evitar duplicados
ALTER TABLE empleos 
ADD UNIQUE KEY IF NOT EXISTS unique_id_externo (id_externo);

-- Agregar índices adicionales si no existen
ALTER TABLE empleos 
ADD INDEX IF NOT EXISTS idx_id_externo (id_externo);

SELECT 'Migración completada exitosamente' AS resultado;





