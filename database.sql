-- Base de datos para el sistema de empleos
-- Ejecutar este script en MySQL para crear la base de datos y tabla

-- Crear la base de datos (descomentar si no existe)
-- CREATE DATABASE IF NOT EXISTS nu_empleos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- USE nu_empleos;

-- Crear tabla de empleos
CREATE TABLE IF NOT EXISTS empleos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    titulo VARCHAR(255) NOT NULL,
    descripcion TEXT,
    empresa VARCHAR(255),
    organizacion VARCHAR(255),
    ubicacion VARCHAR(255),
    salario VARCHAR(100),
    duracion VARCHAR(100),
    fecha_limite VARCHAR(50),
    tipo_asignacion VARCHAR(50),
    enlace_original VARCHAR(500),
    fecha_publicacion DATETIME DEFAULT CURRENT_TIMESTAMP,
    fecha_scraping DATETIME DEFAULT CURRENT_TIMESTAMP,
    activo TINYINT(1) DEFAULT 1,
    id_externo VARCHAR(255),
    UNIQUE KEY unique_id_externo (id_externo),
    INDEX idx_activo (activo),
    INDEX idx_fecha (fecha_publicacion),
    INDEX idx_id_externo (id_externo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insertar algunos empleos de ejemplo (opcional)
INSERT INTO empleos (titulo, descripcion, empresa, ubicacion, salario) VALUES
('Desarrollador Full Stack', 'Buscamos desarrollador con experiencia en Node.js, React y bases de datos. Trabajo remoto disponible.', 'Tech Solutions', 'Madrid, España', '40.000 - 50.000 €'),
('Diseñador UX/UI', 'Experiencia en diseño de interfaces y prototipado. Portfolio requerido.', 'Creative Studio', 'Barcelona, España', '35.000 - 45.000 €'),
('Product Manager', 'Gestionar productos digitales, experiencia en metodologías ágiles.', 'Startup Inc', 'Valencia, España', '45.000 - 60.000 €');

