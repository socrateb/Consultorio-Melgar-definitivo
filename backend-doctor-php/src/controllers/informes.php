<?php
declare(strict_types=1);

function informesEnsureSchema(): void
{
    static $done = false;
    if ($done) {
        return;
    }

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

function informesCreate(array $user): void
{
    informesEnsureSchema();

    $body = jsonBody();
    $pacienteId = parsePositiveInt($body['paciente_id'] ?? null);
    $contenido = requiredText($body['contenido'] ?? null);

    if (!$pacienteId) {
        throw new ApiError(400, 'paciente_id invalido');
    }
    if (!$contenido) {
        throw new ApiError(400, 'contenido es obligatorio');
    }

    $doctorId = parsePositiveInt($user['id'] ?? null);
    if (!$doctorId) {
        throw new ApiError(401, 'Token invalido');
    }

    $paciente = fetchAll('SELECT id FROM pacientes WHERE id = ? LIMIT 1', [$pacienteId]);
    if (!$paciente) {
        throw new ApiError(404, 'Paciente no existe');
    }

    $emitidoEn = mysqlNow();
    executeStatement(
        'INSERT INTO informes (paciente_id, doctor_id, contenido, emitido_en)
         VALUES (?,?,?,?)',
        [$pacienteId, $doctorId, trim($contenido), $emitidoEn]
    );

    $id = (int)db()->lastInsertId();
    syncLogEntityChange('informe', $id);
    emitRealtimeEvent('informe.created', [
        'id' => $id,
        'paciente_id' => $pacienteId,
        'doctor_id' => $doctorId,
        'emitido_en' => $emitidoEn,
    ]);

    jsonResponse(201, [
        'ok' => true,
        'id' => $id,
        'data' => [
            'id' => $id,
            'paciente_id' => $pacienteId,
            'doctor_id' => $doctorId,
            'contenido' => trim($contenido),
            'emitido_en' => $emitidoEn,
        ],
    ]);
}

function informesList(array $user): void
{
    informesEnsureSchema();

    $pacienteId = parsePositiveInt($_GET['paciente_id'] ?? null);
    $q = trim((string)($_GET['q'] ?? ''));
    $limit = (int)($_GET['limit'] ?? 50);
    if ($limit < 1) {
        $limit = 1;
    }
    if ($limit > 200) {
        $limit = 200;
    }

    $sql = 'SELECT i.id, i.paciente_id, i.doctor_id, i.contenido, i.emitido_en, i.creado_en, i.actualizado_en,
                   p.nombres AS paciente_nombres, p.apellidos AS paciente_apellidos
            FROM informes i
            INNER JOIN pacientes p ON p.id = i.paciente_id
            WHERE 1=1';
    $params = [];

    if ($pacienteId) {
        $sql .= ' AND i.paciente_id = ?';
        $params[] = $pacienteId;
    }

    if ($q !== '') {
        $like = '%' . $q . '%';
        $sql .= ' AND (
            p.numero_documento LIKE ?
            OR p.nombres LIKE ?
            OR p.apellidos LIKE ?
            OR CONCAT_WS(" ", p.nombres, p.apellidos) LIKE ?
        )';
        $params[] = $like;
        $params[] = $like;
        $params[] = $like;
        $params[] = $like;
    }

    if (isDoctor($user)) {
        $sql .= ' AND i.doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $sql .= ' ORDER BY i.emitido_en DESC, i.id DESC LIMIT ' . $limit;
    $rows = fetchAll($sql, $params);

    jsonResponse(200, [
        'ok' => true,
        'data' => $rows,
    ]);
}

function informesGet(int $id, array $user): void
{
    informesEnsureSchema();

    $sql = 'SELECT i.id, i.paciente_id, i.doctor_id, i.contenido, i.emitido_en, i.creado_en, i.actualizado_en,
                   p.nombres AS paciente_nombres, p.apellidos AS paciente_apellidos
            FROM informes i
            INNER JOIN pacientes p ON p.id = i.paciente_id
            WHERE i.id = ?';
    $params = [$id];

    if (isDoctor($user)) {
        $sql .= ' AND i.doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $sql .= ' LIMIT 1';
    $rows = fetchAll($sql, $params);
    if (!$rows) {
        throw new ApiError(404, 'Informe no existe');
    }

    jsonResponse(200, [
        'ok' => true,
        'data' => $rows[0],
    ]);
}
