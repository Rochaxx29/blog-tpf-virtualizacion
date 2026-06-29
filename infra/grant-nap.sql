-- ============================================================
-- Grant del usuario de la app para el ENTORNO NAP.
-- Correr DESPUES de schema.sql en la DB de la NAP:
--     mysql -u root -p blog_db < grant-nap.sql
--
-- CT Blog NAP actual: 172.16.90.221.
-- Si la NAP asigna otra IP al CT Blog, reemplazarla en este archivo.
-- El grant del laboratorio (192.168.100.200) ya esta incluido en schema.sql.
-- ============================================================

CREATE USER IF NOT EXISTS 'bloguser'@'172.16.90.221'
    IDENTIFIED BY 'TPFblog2026';

ALTER USER 'bloguser'@'172.16.90.221'
    IDENTIFIED BY 'TPFblog2026';

GRANT SELECT, INSERT, UPDATE, DELETE
    ON blog_db.*
    TO 'bloguser'@'172.16.90.221';

FLUSH PRIVILEGES;
