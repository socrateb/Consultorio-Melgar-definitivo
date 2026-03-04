CREATE TABLE IF NOT EXISTS sync_changes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  source_instance VARCHAR(120) NOT NULL,
  entity VARCHAR(40) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  operation ENUM('upsert','delete') NOT NULL DEFAULT 'upsert',
  payload_json LONGTEXT NULL,
  created_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sync_changes_created (created_en),
  KEY idx_sync_changes_entity (entity, entity_id),
  KEY idx_sync_changes_source (source_instance)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sync_state (
  clave VARCHAR(160) NOT NULL PRIMARY KEY,
  valor_text LONGTEXT NULL,
  actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
