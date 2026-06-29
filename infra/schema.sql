-- ============================================================
-- Schema MariaDB - Blog Personal TPF
-- CT Blog: 192.168.100.200
-- CT DB:   192.168.100.201
-- Password de laboratorio: TPFblog2026
-- ============================================================

CREATE DATABASE IF NOT EXISTS blog_db
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE blog_db;

CREATE TABLE IF NOT EXISTS datos_personales (
    id          INT           PRIMARY KEY AUTO_INCREMENT,
    nombre      VARCHAR(100)  NOT NULL,
    apellido    VARCHAR(100)  NOT NULL,
    dni         VARCHAR(20)   NOT NULL,
    email       VARCHAR(150),
    carrera     VARCHAR(200),
    universidad VARCHAR(200),
    foto_url    VARCHAR(255)  DEFAULT '/static/foto.jpg'
);

CREATE TABLE IF NOT EXISTS entradas (
    id             INT          PRIMARY KEY AUTO_INCREMENT,
    titulo         VARCHAR(255) NOT NULL,
    contenido      TEXT         NOT NULL,
    fecha_creacion DATETIME     DEFAULT CURRENT_TIMESTAMP
);

-- Editar estos datos antes de la entrega final.
-- Se usa id=1 para que el script sea idempotente y no duplique el perfil.
INSERT INTO datos_personales
    (id, nombre, apellido, dni, email, carrera, universidad, foto_url)
VALUES
    (
        1,
        'Felipe',
        'Rocha',
        '44189119',
        'felipe.rocha@alu.frt.utn.edu.ar',
        'Ingenieria en Sistemas de Informacion',
        'Universidad Tecnologica Nacional',
        '/static/foto.jpg'
    )
ON DUPLICATE KEY UPDATE
    nombre      = VALUES(nombre),
    apellido    = VALUES(apellido),
    dni         = VALUES(dni),
    email       = VALUES(email),
    carrera     = VALUES(carrera),
    universidad = VALUES(universidad),
    foto_url    = VALUES(foto_url);

DELETE FROM datos_personales WHERE id <> 1;

CREATE USER IF NOT EXISTS 'bloguser'@'192.168.100.200'
    IDENTIFIED BY 'TPFblog2026';

ALTER USER 'bloguser'@'192.168.100.200'
    IDENTIFIED BY 'TPFblog2026';

GRANT SELECT, INSERT, UPDATE, DELETE
    ON blog_db.*
    TO 'bloguser'@'192.168.100.200';

FLUSH PRIVILEGES;
