<?php
declare(strict_types=1);

function recetasMedicamentos(): void
{
    $q = trim((string)($_GET['q'] ?? ''));
    if ($q !== '') {
        $like = '%' . $q . '%';
        $rows = fetchAll(
            'SELECT id, nombre
             FROM medicamentos
             WHERE nombre LIKE ?
             ORDER BY nombre ASC
             LIMIT 30',
            [$like]
        );
    } else {
        $rows = fetchAll(
            'SELECT id, nombre
             FROM medicamentos
             ORDER BY nombre ASC
             LIMIT 30'
        );
    }

    jsonResponse(200, ['ok' => true, 'data' => $rows]);
}

function recetasStats(array $user): void
{
    $sql = 'SELECT COUNT(*) AS total_hoy FROM recetas WHERE DATE(emitida_en) = CURDATE()';
    $params = [];

    if (isDoctor($user)) {
        $sql .= ' AND doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $rows = fetchAll($sql, $params);
    $total = (int)($rows[0]['total_hoy'] ?? 0);
    jsonResponse(200, ['ok' => true, 'data' => ['total_hoy' => $total]]);
}

function recetasRecent(array $user): void
{
    $limit = (int)($_GET['limit'] ?? 12);
    if ($limit < 1) {
        $limit = 1;
    }
    if ($limit > 50) {
        $limit = 50;
    }

    $sql = 'SELECT r.id, r.consulta_id, r.paciente_id, r.doctor_id, r.emitida_en, r.estado, r.notas,
                   p.nombres AS paciente_nombres, p.apellidos AS paciente_apellidos,
                   p.tipo_documento AS paciente_tipo_documento, p.numero_documento AS paciente_numero_documento
            FROM recetas r
            INNER JOIN pacientes p ON p.id = r.paciente_id
            WHERE 1=1';
    $params = [];

    if (isDoctor($user)) {
        $sql .= ' AND r.doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $sql .= ' ORDER BY r.emitida_en DESC LIMIT ' . $limit;
    $rows = fetchAll($sql, $params);
    jsonResponse(200, ['ok' => true, 'data' => $rows]);
}

function recetasList(array $user): void
{
    $pacienteId = parsePositiveInt($_GET['paciente_id'] ?? null);
    if (!$pacienteId) {
        throw new ApiError(400, 'paciente_id es obligatorio');
    }

    $sql = 'SELECT r.id, r.consulta_id, r.paciente_id, r.doctor_id, r.emitida_en, r.estado, r.notas
            FROM recetas r
            WHERE r.paciente_id = ?';
    $params = [$pacienteId];

    if (isDoctor($user)) {
        $sql .= ' AND r.doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $sql .= ' ORDER BY r.emitida_en DESC LIMIT 300';
    $rows = fetchAll($sql, $params);
    jsonResponse(200, ['ok' => true, 'data' => $rows]);
}

function recetasGet(int $id, array $user): void
{
    $receta = fetchRecetaById($id, $user);
    if (!$receta) {
        throw new ApiError(404, 'Receta no existe');
    }

    $items = fetchAll(
        'SELECT ri.*, m.nombre AS medicamento_nombre
         FROM receta_items ri
         LEFT JOIN medicamentos m ON m.id = ri.medicamento_id
         WHERE ri.receta_id = ?
         ORDER BY ri.id ASC',
        [$id]
    );

    jsonResponse(200, ['ok' => true, 'data' => ['receta' => $receta, 'items' => $items]]);
}

function recetasCreate(array $user): void
{
    $body = jsonBody();
    $consultaId = parsePositiveInt($body['consulta_id'] ?? null);
    $pacienteId = parsePositiveInt($body['paciente_id'] ?? null);
    $notas = nullable($body['notas'] ?? null);
    $items = normalizeRecetaItems($body['items'] ?? null);

    if (!$consultaId) {
        throw new ApiError(400, 'consulta_id invalido');
    }
    if (!$pacienteId) {
        throw new ApiError(400, 'paciente_id invalido');
    }

    $doctorId = parsePositiveInt($user['id'] ?? null);
    if (!$doctorId) {
        throw new ApiError(401, 'Token invalido');
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        validarConsulta($pdo, $consultaId, $pacienteId, $user, $doctorId);

        executeStatement(
            "INSERT INTO recetas (consulta_id, paciente_id, doctor_id, notas, estado)
             VALUES (?,?,?,?, 'activa')",
            [$consultaId, $pacienteId, $doctorId, $notas],
            $pdo
        );

        $recetaId = (int)$pdo->lastInsertId();
        insertarRecetaItems($pdo, $recetaId, $items);

        $pdo->commit();
        try {
            syncLogEntityChange('receta', $recetaId);
        } catch (Throwable $e) {
            unset($e);
        }
        try {
            emitRealtimeEvent('receta.created', [
            'id' => $recetaId,
            'consulta_id' => $consultaId,
            'paciente_id' => $pacienteId,
            'doctor_id' => $doctorId,
            'estado' => 'activa',
        ]);
        } catch (Throwable $e) {
            unset($e);
        }
        jsonResponse(201, ['ok' => true, 'id' => $recetaId]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

function recetasUpdate(int $id, array $user): void
{
    $body = jsonBody();
    $consultaId = parsePositiveInt($body['consulta_id'] ?? null);
    $pacienteId = parsePositiveInt($body['paciente_id'] ?? null);
    $notas = nullable($body['notas'] ?? null);
    $items = normalizeRecetaItems($body['items'] ?? null);

    if (!$consultaId) {
        throw new ApiError(400, 'consulta_id invalido');
    }
    if (!$pacienteId) {
        throw new ApiError(400, 'paciente_id invalido');
    }

    $doctorId = parsePositiveInt($user['id'] ?? null);
    if (!$doctorId) {
        throw new ApiError(401, 'Token invalido');
    }

    $current = fetchRecetaById($id, $user);
    if (!$current) {
        throw new ApiError(404, 'Receta no existe');
    }
    if (($current['estado'] ?? '') === 'anulada') {
        throw new ApiError(409, 'No se puede editar una receta anulada');
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        validarConsulta($pdo, $consultaId, $pacienteId, $user, $doctorId);

        executeStatement(
            'UPDATE recetas
             SET consulta_id = ?, paciente_id = ?, notas = ?
             WHERE id = ?',
            [$consultaId, $pacienteId, $notas, $id],
            $pdo
        );

        executeStatement('DELETE FROM receta_items WHERE receta_id = ?', [$id], $pdo);
        insertarRecetaItems($pdo, $id, $items);

        $pdo->commit();
        try {
            syncLogEntityChange('receta', $id);
        } catch (Throwable $e) {
            unset($e);
        }
        try {
            emitRealtimeEvent('receta.updated', [
            'id' => $id,
            'consulta_id' => $consultaId,
            'paciente_id' => $pacienteId,
            'doctor_id' => $doctorId,
        ]);
        } catch (Throwable $e) {
            unset($e);
        }
        jsonResponse(200, ['ok' => true, 'id' => $id]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

function recetasAnular(int $id, array $user): void
{
    $body = jsonBody();
    $motivo = trim((string)($body['motivo'] ?? ''));

    $current = fetchRecetaById($id, $user);
    if (!$current) {
        throw new ApiError(404, 'Receta no existe');
    }

    if (($current['estado'] ?? '') === 'anulada') {
        jsonResponse(200, ['ok' => true, 'data' => ['id' => $id, 'estado' => 'anulada']]);
    }

    $stamp = mysqlNow();
    $anuladoMsg = $motivo !== ''
        ? "[ANULADA {$stamp}] Motivo: {$motivo}"
        : "[ANULADA {$stamp}] Sin motivo especificado";
    $notasActuales = trim((string)($current['notas'] ?? ''));
    $notasNuevas = $notasActuales !== '' ? "{$notasActuales}\n{$anuladoMsg}" : $anuladoMsg;

    $sql = "UPDATE recetas SET estado = 'anulada', notas = ? WHERE id = ?";
    $params = [$notasNuevas, $id];
    if (isDoctor($user)) {
        $sql .= ' AND doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $stmt = executeStatement($sql, $params);
    if ($stmt->rowCount() === 0) {
        throw new ApiError(404, 'Receta no existe');
    }

    syncLogEntityChange('receta', $id);
    emitRealtimeEvent('receta.cancelled', [
        'id' => $id,
        'consulta_id' => (int)$current['consulta_id'],
        'paciente_id' => (int)$current['paciente_id'],
        'doctor_id' => (int)$current['doctor_id'],
        'estado' => 'anulada',
        'motivo' => $motivo !== '' ? $motivo : null,
    ]);
    jsonResponse(200, ['ok' => true, 'data' => ['id' => $id, 'estado' => 'anulada']]);
}

function fetchRecetaById(int $id, array $user): ?array
{
    $sql = 'SELECT * FROM recetas WHERE id = ?';
    $params = [$id];

    if (isDoctor($user)) {
        $sql .= ' AND doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $sql .= ' LIMIT 1';
    $rows = fetchAll($sql, $params);
    return $rows[0] ?? null;
}

function normalizeRecetaItems($itemsRaw): array
{
    if (!is_array($itemsRaw) || count($itemsRaw) === 0) {
        throw new ApiError(400, 'Debe incluir al menos 1 item en la receta');
    }

    $out = [];
    foreach ($itemsRaw as $it) {
        if (!is_array($it)) {
            throw new ApiError(400, 'Item de receta invalido');
        }

        $medicamentoId = parsePositiveInt($it['medicamento_id'] ?? null);
        $medicamentoLibre = nullable($it['medicamento_libre'] ?? null);
        $dosis = trim((string)($it['dosis'] ?? ''));
        $frecuencia = trim((string)($it['frecuencia'] ?? ''));
        $duracionDias = parsePositiveInt($it['duracion_dias'] ?? null);

        if ($dosis === '') {
            throw new ApiError(400, 'Cada item debe tener dosis');
        }
        if ($frecuencia === '') {
            throw new ApiError(400, 'Cada item debe tener frecuencia');
        }
        if (!$duracionDias) {
            throw new ApiError(400, 'Cada item debe tener duracion_dias (>0)');
        }
        if (!$medicamentoId && !$medicamentoLibre) {
            throw new ApiError(400, 'Cada item debe tener medicamento_id o medicamento_libre');
        }

        $out[] = [
            'medicamento_id' => $medicamentoId,
            'medicamento_libre' => $medicamentoLibre,
            'dosis' => $dosis,
            'via_administracion' => nullable($it['via_administracion'] ?? null),
            'frecuencia' => $frecuencia,
            'horario' => nullable($it['horario'] ?? null),
            'duracion_dias' => $duracionDias,
            'fecha_inicio' => nullable($it['fecha_inicio'] ?? null),
            'instrucciones' => nullable($it['instrucciones'] ?? null),
            'cantidad' => numericOrNull($it['cantidad'] ?? null),
            'repeticiones' => numericOrNull($it['repeticiones'] ?? null),
        ];
    }

    return $out;
}

function insertarRecetaItems(PDO $pdo, int $recetaId, array $items): void
{
    foreach ($items as $item) {
        executeStatement(
            'INSERT INTO receta_items
             (receta_id, medicamento_id, medicamento_libre, dosis, via_administracion, frecuencia, horario,
              duracion_dias, fecha_inicio, instrucciones, cantidad, repeticiones)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
            [
                $recetaId,
                $item['medicamento_id'],
                $item['medicamento_libre'],
                $item['dosis'],
                $item['via_administracion'],
                $item['frecuencia'],
                $item['horario'],
                $item['duracion_dias'],
                $item['fecha_inicio'],
                $item['instrucciones'],
                $item['cantidad'],
                $item['repeticiones'],
            ],
            $pdo
        );
    }
}

function validarConsulta(PDO $pdo, int $consultaId, int $pacienteId, array $user, int $doctorId): void
{
    $rows = fetchAll(
        'SELECT id, paciente_id, doctor_id
         FROM consultas
         WHERE id = ?
         LIMIT 1',
        [$consultaId],
        $pdo
    );

    $consulta = $rows[0] ?? null;
    if (!$consulta) {
        throw new ApiError(400, 'consulta_id no existe');
    }

    if ((int)$consulta['paciente_id'] !== $pacienteId) {
        throw new ApiError(400, 'consulta_id no pertenece al paciente_id enviado');
    }

    if (isDoctor($user) && (int)$consulta['doctor_id'] !== $doctorId) {
        throw new ApiError(403, 'Sin permisos para usar consulta de otro doctor');
    }
}
