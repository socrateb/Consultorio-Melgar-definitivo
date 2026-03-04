<?php
declare(strict_types=1);

function syncEnabled(): bool
{
    $value = strtolower(trim(envValue('SYNC_ENABLED', '1')));
    return in_array($value, ['1', 'true', 'yes', 'on'], true);
}

function syncNormalizeBaseUrl(string $value): string
{
    return rtrim(trim($value), '/');
}

function syncRemoteApiUrl(): string
{
    return syncNormalizeBaseUrl(envValue('SYNC_REMOTE_API_URL', ''));
}

function syncPullLimit(): int
{
    $value = (int)envValue('SYNC_PULL_LIMIT', '200');
    if ($value < 10) return 10;
    if ($value > 500) return 500;
    return $value;
}

function syncHttpTimeout(): float
{
    $value = (float)envValue('SYNC_HTTP_TIMEOUT', '12');
    if ($value < 2) return 2.0;
    if ($value > 60) return 60.0;
    return $value;
}

function syncSharedKey(): string
{
    return trim(envValue('SYNC_SHARED_KEY', ''));
}

function syncInstanceId(): string
{
    $configured = trim(envValue('SYNC_INSTANCE_ID', ''));
    if ($configured !== '') {
        return $configured;
    }

    $seed = implode('|', [
        envValue('APP_ENV', 'dev'),
        envValue('DB_HOST', '127.0.0.1'),
        envValue('DB_NAME', 'doctor'),
        php_uname('n'),
    ]);
    return substr(hash('sha256', $seed), 0, 16);
}

function syncReadHeader(string $name): string
{
    $serverKey = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
    $value = $_SERVER[$serverKey] ?? '';
    if (is_string($value) && $value !== '') {
        return trim($value);
    }

    if (function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        foreach ($headers as $k => $v) {
            if (strtolower((string)$k) === strtolower($name)) {
                return trim((string)$v);
            }
        }
    }

    return '';
}

function syncRequestHasValidKey(): bool
{
    $shared = syncSharedKey();
    if ($shared === '') {
        return false;
    }
    $provided = syncReadHeader('X-Sync-Key');
    if ($provided === '') {
        return false;
    }
    return hash_equals($shared, $provided);
}

function syncEnsureSchema(): void
{
    static $done = false;
    if ($done) {
        return;
    }

    executeStatement(
        "CREATE TABLE IF NOT EXISTS sync_changes (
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
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    executeStatement(
        "CREATE TABLE IF NOT EXISTS sync_state (
            clave VARCHAR(160) NOT NULL PRIMARY KEY,
            valor_text LONGTEXT NULL,
            actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    executeStatement(
        "CREATE TABLE IF NOT EXISTS informes (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            paciente_id BIGINT UNSIGNED NOT NULL,
            doctor_id BIGINT UNSIGNED NOT NULL,
            contenido LONGTEXT NOT NULL,
            emitido_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            KEY idx_informes_paciente (paciente_id),
            KEY idx_informes_doctor (doctor_id),
            KEY idx_informes_emitido (emitido_en)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    $done = true;
}

function syncStateGet(string $key, string $default = ''): string
{
    syncEnsureSchema();
    $rows = fetchAll('SELECT valor_text FROM sync_state WHERE clave = ? LIMIT 1', [$key]);
    if (!$rows) {
        return $default;
    }
    $value = $rows[0]['valor_text'] ?? null;
    if ($value === null) {
        return $default;
    }
    return (string)$value;
}

function syncStateSet(string $key, string $value): void
{
    syncEnsureSchema();
    executeStatement(
        'INSERT INTO sync_state (clave, valor_text) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE valor_text = VALUES(valor_text)',
        [$key, $value]
    );
}

function syncCursorKeyForRemote(string $remoteBase): string
{
    return 'sync.pull.cursor.' . sha1($remoteBase);
}

function syncJsonEncode($value): string
{
    $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        throw new ApiError(500, 'No se pudo serializar payload de sync');
    }
    return $json;
}

function syncFetchEntitySnapshot(string $entity, int $id): ?array
{
    if ($entity === 'paciente') {
        $rows = fetchAll('SELECT * FROM pacientes WHERE id = ? LIMIT 1', [$id]);
        return $rows[0] ?? null;
    }

    if ($entity === 'consulta') {
        $rows = fetchAll('SELECT * FROM consultas WHERE id = ? LIMIT 1', [$id]);
        return $rows[0] ?? null;
    }

    if ($entity === 'usuario') {
        $rows = fetchAll(
            'SELECT id, usuario, hash_password, nombre_completo, rol, activo, ultimo_login, creado_en, actualizado_en
             FROM usuarios
             WHERE id = ?
             LIMIT 1',
            [$id]
        );
        return $rows[0] ?? null;
    }

    if ($entity === 'receta') {
        $rows = fetchAll('SELECT * FROM recetas WHERE id = ? LIMIT 1', [$id]);
        if (!$rows) {
            return null;
        }
        $items = fetchAll(
            'SELECT id, receta_id, medicamento_id, medicamento_libre, dosis, via_administracion, frecuencia, horario,
                    duracion_dias, fecha_inicio, instrucciones, cantidad, repeticiones
             FROM receta_items
             WHERE receta_id = ?
             ORDER BY id ASC',
            [$id]
        );
        return [
            'receta' => $rows[0],
            'items' => $items,
        ];
    }

    if ($entity === 'informe') {
        $rows = fetchAll('SELECT * FROM informes WHERE id = ? LIMIT 1', [$id]);
        return $rows[0] ?? null;
    }

    return null;
}

function syncLogEntityChange(string $entity, int $entityId): void
{
    if (!syncEnabled()) {
        return;
    }

    syncEnsureSchema();
    $payload = syncFetchEntitySnapshot($entity, $entityId);
    if ($payload === null) {
        return;
    }

    executeStatement(
        'INSERT INTO sync_changes (source_instance, entity, entity_id, operation, payload_json)
         VALUES (?,?,?,?,?)',
        [
            syncInstanceId(),
            $entity,
            $entityId,
            'upsert',
            syncJsonEncode($payload),
        ]
    );
}

function syncLastChangeId(): int
{
    syncEnsureSchema();
    $rows = fetchAll('SELECT MAX(id) AS max_id FROM sync_changes');
    return (int)($rows[0]['max_id'] ?? 0);
}

function syncListChanges(int $afterId, int $limit, string $excludeSource = ''): array
{
    syncEnsureSchema();
    if ($limit < 1) $limit = 1;
    if ($limit > 500) $limit = 500;

    $sql = 'SELECT id, source_instance, entity, entity_id, operation, payload_json, created_en
            FROM sync_changes
            WHERE id > ?';
    $params = [$afterId];

    if ($excludeSource !== '') {
        $sql .= ' AND source_instance <> ?';
        $params[] = $excludeSource;
    }

    $sql .= ' ORDER BY id ASC LIMIT ' . (int)$limit;
    $rows = fetchAll($sql, $params);
    $out = [];

    foreach ($rows as $row) {
        $payloadJson = (string)($row['payload_json'] ?? '');
        $payload = null;
        if ($payloadJson !== '') {
            $decoded = json_decode($payloadJson, true);
            if (is_array($decoded)) {
                $payload = $decoded;
            }
        }

        $out[] = [
            'id' => (int)$row['id'],
            'source_instance' => (string)$row['source_instance'],
            'entity' => (string)$row['entity'],
            'entity_id' => (int)$row['entity_id'],
            'operation' => (string)$row['operation'],
            'payload' => $payload,
            'created_en' => (string)$row['created_en'],
        ];
    }

    return $out;
}

function syncBuildSnapshot(): array
{
    syncEnsureSchema();

    $usuarios = fetchAll(
        'SELECT id, usuario, hash_password, nombre_completo, rol, activo, ultimo_login, creado_en, actualizado_en
         FROM usuarios
         ORDER BY id ASC'
    );

    $pacientes = fetchAll('SELECT * FROM pacientes ORDER BY id ASC');
    $consultas = fetchAll('SELECT * FROM consultas ORDER BY id ASC');
    $recetasRows = fetchAll('SELECT * FROM recetas ORDER BY id ASC');
    $informes = fetchAll('SELECT * FROM informes ORDER BY id ASC');
    $itemsRows = fetchAll(
        'SELECT id, receta_id, medicamento_id, medicamento_libre, dosis, via_administracion, frecuencia, horario,
                duracion_dias, fecha_inicio, instrucciones, cantidad, repeticiones
         FROM receta_items
         ORDER BY receta_id ASC, id ASC'
    );

    $itemsByReceta = [];
    foreach ($itemsRows as $item) {
        $recetaId = (int)$item['receta_id'];
        if (!isset($itemsByReceta[$recetaId])) {
            $itemsByReceta[$recetaId] = [];
        }
        $itemsByReceta[$recetaId][] = $item;
    }

    $recetas = [];
    foreach ($recetasRows as $row) {
        $id = (int)$row['id'];
        $recetas[] = [
            'receta' => $row,
            'items' => $itemsByReceta[$id] ?? [],
        ];
    }

    return [
        'usuarios' => $usuarios,
        'pacientes' => $pacientes,
        'consultas' => $consultas,
        'recetas' => $recetas,
        'informes' => $informes,
    ];
}

function syncUpsertUsuario(array $u): void
{
    executeStatement(
        'INSERT INTO usuarios
         (id, usuario, hash_password, nombre_completo, rol, activo, ultimo_login, creado_en, actualizado_en)
         VALUES (?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           usuario = VALUES(usuario),
           hash_password = VALUES(hash_password),
           nombre_completo = VALUES(nombre_completo),
           rol = VALUES(rol),
           activo = VALUES(activo),
           ultimo_login = VALUES(ultimo_login),
           creado_en = VALUES(creado_en),
           actualizado_en = VALUES(actualizado_en)',
        [
            (int)($u['id'] ?? 0),
            (string)($u['usuario'] ?? ''),
            (string)($u['hash_password'] ?? ''),
            (string)($u['nombre_completo'] ?? ''),
            (string)($u['rol'] ?? 'doctor'),
            (int)($u['activo'] ?? 1),
            $u['ultimo_login'] ?? null,
            $u['creado_en'] ?? mysqlNow(),
            $u['actualizado_en'] ?? mysqlNow(),
        ]
    );
}

function syncUpsertPaciente(array $p): void
{
    $nombres = uppercaseText((string)($p['nombres'] ?? ''));
    $apellidos = uppercaseText((string)($p['apellidos'] ?? ''));

    executeStatement(
        'INSERT INTO pacientes
         (id, tipo_documento, numero_documento, nombres, apellidos, fecha_nacimiento, sexo, telefono, email, direccion,
          contacto_emergencia_nombre, contacto_emergencia_tel, seguro, notas, creado_en, actualizado_en)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           tipo_documento = VALUES(tipo_documento),
           numero_documento = VALUES(numero_documento),
           nombres = VALUES(nombres),
           apellidos = VALUES(apellidos),
           fecha_nacimiento = VALUES(fecha_nacimiento),
           sexo = VALUES(sexo),
           telefono = VALUES(telefono),
           email = VALUES(email),
           direccion = VALUES(direccion),
           contacto_emergencia_nombre = VALUES(contacto_emergencia_nombre),
           contacto_emergencia_tel = VALUES(contacto_emergencia_tel),
           seguro = VALUES(seguro),
           notas = VALUES(notas),
           creado_en = VALUES(creado_en),
           actualizado_en = VALUES(actualizado_en)',
        [
            (int)($p['id'] ?? 0),
            (string)($p['tipo_documento'] ?? ''),
            (string)($p['numero_documento'] ?? ''),
            $nombres,
            $apellidos,
            $p['fecha_nacimiento'] ?? null,
            $p['sexo'] ?? null,
            $p['telefono'] ?? null,
            $p['email'] ?? null,
            $p['direccion'] ?? null,
            $p['contacto_emergencia_nombre'] ?? null,
            $p['contacto_emergencia_tel'] ?? null,
            $p['seguro'] ?? null,
            $p['notas'] ?? null,
            $p['creado_en'] ?? mysqlNow(),
            $p['actualizado_en'] ?? mysqlNow(),
        ]
    );
}

function syncUpsertConsulta(array $c): void
{
    executeStatement(
        'INSERT INTO consultas
         (id, paciente_id, doctor_id, fecha_consulta, motivo, anamnesis, examen_fisico, evaluacion, plan, presion_arterial,
          frecuencia_cardiaca, peso_kg, estatura_m, estado, creado_en, actualizado_en)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           paciente_id = VALUES(paciente_id),
           doctor_id = VALUES(doctor_id),
           fecha_consulta = VALUES(fecha_consulta),
           motivo = VALUES(motivo),
           anamnesis = VALUES(anamnesis),
           examen_fisico = VALUES(examen_fisico),
           evaluacion = VALUES(evaluacion),
           plan = VALUES(plan),
           presion_arterial = VALUES(presion_arterial),
           frecuencia_cardiaca = VALUES(frecuencia_cardiaca),
           peso_kg = VALUES(peso_kg),
           estatura_m = VALUES(estatura_m),
           estado = VALUES(estado),
           creado_en = VALUES(creado_en),
           actualizado_en = VALUES(actualizado_en)',
        [
            (int)($c['id'] ?? 0),
            (int)($c['paciente_id'] ?? 0),
            (int)($c['doctor_id'] ?? 0),
            $c['fecha_consulta'] ?? mysqlNow(),
            $c['motivo'] ?? null,
            $c['anamnesis'] ?? null,
            $c['examen_fisico'] ?? null,
            $c['evaluacion'] ?? null,
            $c['plan'] ?? null,
            $c['presion_arterial'] ?? null,
            $c['frecuencia_cardiaca'] ?? null,
            $c['peso_kg'] ?? null,
            $c['estatura_m'] ?? null,
            $c['estado'] ?? 'cerrada',
            $c['creado_en'] ?? mysqlNow(),
            $c['actualizado_en'] ?? mysqlNow(),
        ]
    );
}

function syncUpsertReceta(array $payload): void
{
    $r = $payload['receta'] ?? null;
    if (!is_array($r)) {
        return;
    }

    executeStatement(
        'INSERT INTO recetas
         (id, consulta_id, paciente_id, doctor_id, emitida_en, notas, estado, url_pdf, creado_en)
         VALUES (?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           consulta_id = VALUES(consulta_id),
           paciente_id = VALUES(paciente_id),
           doctor_id = VALUES(doctor_id),
           emitida_en = VALUES(emitida_en),
           notas = VALUES(notas),
           estado = VALUES(estado),
           url_pdf = VALUES(url_pdf),
           creado_en = VALUES(creado_en)',
        [
            (int)($r['id'] ?? 0),
            (int)($r['consulta_id'] ?? 0),
            (int)($r['paciente_id'] ?? 0),
            (int)($r['doctor_id'] ?? 0),
            $r['emitida_en'] ?? mysqlNow(),
            $r['notas'] ?? null,
            $r['estado'] ?? 'activa',
            $r['url_pdf'] ?? null,
            $r['creado_en'] ?? mysqlNow(),
        ]
    );

    $recetaId = (int)($r['id'] ?? 0);
    executeStatement('DELETE FROM receta_items WHERE receta_id = ?', [$recetaId]);

    $items = $payload['items'] ?? [];
    if (!is_array($items)) {
        $items = [];
    }

    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        executeStatement(
            'INSERT INTO receta_items
             (id, receta_id, medicamento_id, medicamento_libre, dosis, via_administracion, frecuencia, horario,
              duracion_dias, fecha_inicio, instrucciones, cantidad, repeticiones)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
             ON DUPLICATE KEY UPDATE
               receta_id = VALUES(receta_id),
               medicamento_id = VALUES(medicamento_id),
               medicamento_libre = VALUES(medicamento_libre),
               dosis = VALUES(dosis),
               via_administracion = VALUES(via_administracion),
               frecuencia = VALUES(frecuencia),
               horario = VALUES(horario),
               duracion_dias = VALUES(duracion_dias),
               fecha_inicio = VALUES(fecha_inicio),
               instrucciones = VALUES(instrucciones),
               cantidad = VALUES(cantidad),
               repeticiones = VALUES(repeticiones)',
            [
                (int)($item['id'] ?? 0),
                $recetaId,
                $item['medicamento_id'] ?? null,
                $item['medicamento_libre'] ?? null,
                (string)($item['dosis'] ?? ''),
                $item['via_administracion'] ?? null,
                (string)($item['frecuencia'] ?? ''),
                $item['horario'] ?? null,
                (int)($item['duracion_dias'] ?? 1),
                $item['fecha_inicio'] ?? null,
                $item['instrucciones'] ?? null,
                $item['cantidad'] ?? null,
                $item['repeticiones'] ?? null,
            ]
        );
    }
}

function syncUpsertInforme(array $i): void
{
    executeStatement(
        'INSERT INTO informes
         (id, paciente_id, doctor_id, contenido, emitido_en, creado_en, actualizado_en)
         VALUES (?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           paciente_id = VALUES(paciente_id),
           doctor_id = VALUES(doctor_id),
           contenido = VALUES(contenido),
           emitido_en = VALUES(emitido_en),
           creado_en = VALUES(creado_en),
           actualizado_en = VALUES(actualizado_en)',
        [
            (int)($i['id'] ?? 0),
            (int)($i['paciente_id'] ?? 0),
            (int)($i['doctor_id'] ?? 0),
            (string)($i['contenido'] ?? ''),
            $i['emitido_en'] ?? mysqlNow(),
            $i['creado_en'] ?? mysqlNow(),
            $i['actualizado_en'] ?? mysqlNow(),
        ]
    );
}

function syncApplyChange(array $change): void
{
    $entity = (string)($change['entity'] ?? '');
    $operation = (string)($change['operation'] ?? 'upsert');
    $payload = $change['payload'] ?? null;

    if ($operation !== 'upsert') {
        return;
    }
    if (!is_array($payload)) {
        return;
    }

    if ($entity === 'usuario') {
        syncUpsertUsuario($payload);
        return;
    }
    if ($entity === 'paciente') {
        syncUpsertPaciente($payload);
        return;
    }
    if ($entity === 'consulta') {
        syncUpsertConsulta($payload);
        return;
    }
    if ($entity === 'receta') {
        syncUpsertReceta($payload);
        return;
    }
    if ($entity === 'informe') {
        syncUpsertInforme($payload);
    }
}

function syncApplySnapshot(array $snapshot): void
{
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $usuarios = $snapshot['usuarios'] ?? [];
        if (is_array($usuarios)) {
            foreach ($usuarios as $u) {
                if (is_array($u)) {
                    syncUpsertUsuario($u);
                }
            }
        }

        $pacientes = $snapshot['pacientes'] ?? [];
        if (is_array($pacientes)) {
            foreach ($pacientes as $p) {
                if (is_array($p)) {
                    syncUpsertPaciente($p);
                }
            }
        }

        $consultas = $snapshot['consultas'] ?? [];
        if (is_array($consultas)) {
            foreach ($consultas as $c) {
                if (is_array($c)) {
                    syncUpsertConsulta($c);
                }
            }
        }

        $recetas = $snapshot['recetas'] ?? [];
        if (is_array($recetas)) {
            foreach ($recetas as $r) {
                if (is_array($r)) {
                    syncUpsertReceta($r);
                }
            }
        }

        $informes = $snapshot['informes'] ?? [];
        if (is_array($informes)) {
            foreach ($informes as $i) {
                if (is_array($i)) {
                    syncUpsertInforme($i);
                }
            }
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

function syncHttpJson(string $method, string $url, ?array $payload, string $sharedKey, float $timeout): array
{
    $headers = [
        'Accept: application/json',
        'X-Sync-Key: ' . $sharedKey,
    ];

    $content = '';
    if ($payload !== null) {
        $headers[] = 'Content-Type: application/json';
        $content = syncJsonEncode($payload);
    }

    $context = stream_context_create([
        'http' => [
            'method' => strtoupper($method),
            'header' => implode("\r\n", $headers) . "\r\n",
            'content' => $content,
            'timeout' => $timeout,
            'ignore_errors' => true,
        ],
    ]);

    $raw = @file_get_contents($url, false, $context);
    $status = 0;
    // $http_response_header se expone en el mismo scope donde se llama file_get_contents.
    if (isset($http_response_header) && is_array($http_response_header) && isset($http_response_header[0])) {
        $statusLine = (string)$http_response_header[0];
        // Compatible con "HTTP/1.1 200 OK" y "HTTP/2 200".
        if (preg_match('#^HTTP/\S+\s+(\d{3})(?:\s|$)#i', $statusLine, $m)) {
            $status = (int)$m[1];
        }
    }

    if ($raw === false && $status === 0) {
        throw new ApiError(502, 'No se pudo conectar con servidor remoto de sync');
    }

    $decoded = json_decode((string)$raw, true);
    if (!is_array($decoded)) {
        throw new ApiError(502, 'Respuesta de sync remoto no valida');
    }

    if ($status < 200 || $status >= 300 || !($decoded['ok'] ?? false)) {
        $message = (string)($decoded['error'] ?? 'Sync remoto rechazo la solicitud');
        throw new ApiError($status >= 400 ? $status : 502, $message);
    }

    return $decoded;
}

function syncPullFromRemote(): array
{
    if (!syncEnabled()) {
        return [
            'enabled' => false,
            'snapshot_applied' => false,
            'changes_applied' => 0,
            'cursor_before' => 0,
            'cursor_after' => 0,
        ];
    }

    $remoteBase = syncRemoteApiUrl();
    if ($remoteBase === '') {
        throw new ApiError(400, 'SYNC_REMOTE_API_URL no configurado');
    }

    $sharedKey = syncSharedKey();
    if ($sharedKey === '') {
        throw new ApiError(400, 'SYNC_SHARED_KEY no configurado');
    }

    syncEnsureSchema();

    $cursorKey = syncCursorKeyForRemote($remoteBase);
    $cursorBefore = (int)syncStateGet($cursorKey, '0');
    $cursor = $cursorBefore;
    $snapshotApplied = false;
    $applied = 0;
    $limit = syncPullLimit();
    $timeout = syncHttpTimeout();
    $self = syncInstanceId();

    if ($cursor === 0) {
        $snapshotResp = syncHttpJson('GET', $remoteBase . '/sync/snapshot', null, $sharedKey, $timeout);
        $snapshotData = $snapshotResp['data'] ?? [];
        if (!is_array($snapshotData)) {
            $snapshotData = [];
        }
        syncApplySnapshot($snapshotData);
        $snapshotApplied = true;
        $cursor = max($cursor, (int)($snapshotResp['last_change_id'] ?? 0));
    }

    $batchSafety = 0;
    while (true) {
        $batchSafety += 1;
        if ($batchSafety > 30) {
            break;
        }

        $query = http_build_query([
            'after_id' => $cursor,
            'limit' => $limit,
            'exclude_source' => $self,
        ]);
        $resp = syncHttpJson('GET', $remoteBase . '/sync/changes?' . $query, null, $sharedKey, $timeout);
        $rows = $resp['data'] ?? [];
        if (!is_array($rows) || count($rows) === 0) {
            break;
        }

        foreach ($rows as $change) {
            if (!is_array($change)) {
                continue;
            }
            syncApplyChange($change);
            $cursor = max($cursor, (int)($change['id'] ?? 0));
            $applied += 1;
        }

        if (count($rows) < $limit) {
            break;
        }
    }

    syncStateSet($cursorKey, (string)$cursor);
    return [
        'enabled' => true,
        'snapshot_applied' => $snapshotApplied,
        'changes_applied' => $applied,
        'cursor_before' => $cursorBefore,
        'cursor_after' => $cursor,
        'remote_base' => $remoteBase,
    ];
}
