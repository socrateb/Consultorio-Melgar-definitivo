<?php
declare(strict_types=1);

function consultasOperacionLikeCondition(string $tablePrefix = ''): string
{
    $prefix = $tablePrefix !== '' ? $tablePrefix . '.' : '';
    $blob = "LOWER(CONCAT_WS(' ', COALESCE(" . $prefix . "motivo,''), COALESCE(" . $prefix . "evaluacion,''), COALESCE(" . $prefix . "plan,'')))";
    return '(' . $blob . " LIKE '%operac%'"
        . ' OR ' . $blob . " LIKE '%operar%'"
        . ' OR ' . $blob . " LIKE '%cirug%'"
        . ' OR ' . $blob . " LIKE '%quirurg%')";
}

function consultasStats(array $user): void
{
    $sql = 'SELECT COUNT(*) AS total_hoy, COUNT(DISTINCT paciente_id) AS pacientes_atendidos_hoy
            FROM consultas
            WHERE DATE(fecha_consulta) = CURDATE()';
    $params = [];

    if (isDoctor($user)) {
        $sql .= ' AND doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $rows = fetchAll($sql, $params);
    $total = (int)($rows[0]['total_hoy'] ?? 0);
    $pacientesAtendidos = (int)($rows[0]['pacientes_atendidos_hoy'] ?? 0);
    jsonResponse(200, ['ok' => true, 'data' => [
        'total_hoy' => $total,
        'pacientes_atendidos_hoy' => $pacientesAtendidos,
    ]]);
}

function consultasStatsWeekly(array $user): void
{
    $today = new DateTimeImmutable('today');
    $start = $today->modify('-6 days')->format('Y-m-d');
    $end = $today->format('Y-m-d');
    $operCondition = consultasOperacionLikeCondition('c');

    $sql = 'SELECT DATE(c.fecha_consulta) AS fecha,
                   COUNT(DISTINCT c.paciente_id) AS pacientes_vistos,
                   COUNT(DISTINCT CASE WHEN ' . $operCondition . ' THEN c.paciente_id END) AS pacientes_operacion
            FROM consultas c
            WHERE DATE(c.fecha_consulta) BETWEEN ? AND ?';
    $params = [$start, $end];

    if (isDoctor($user)) {
        $sql .= ' AND c.doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $sql .= ' GROUP BY DATE(c.fecha_consulta) ORDER BY fecha ASC';
    $rows = fetchAll($sql, $params);

    $byDate = [];
    foreach ($rows as $row) {
        $fecha = (string)($row['fecha'] ?? '');
        if ($fecha === '') continue;
        $byDate[$fecha] = [
            'pacientes_vistos' => (int)($row['pacientes_vistos'] ?? 0),
            'pacientes_operacion' => (int)($row['pacientes_operacion'] ?? 0),
        ];
    }

    $days = [];
    for ($i = 0; $i < 7; $i += 1) {
        $fecha = $today->modify('-' . (6 - $i) . ' days')->format('Y-m-d');
        $days[] = [
            'fecha' => $fecha,
            'pacientes_vistos' => (int)($byDate[$fecha]['pacientes_vistos'] ?? 0),
            'pacientes_operacion' => (int)($byDate[$fecha]['pacientes_operacion'] ?? 0),
        ];
    }

    jsonResponse(200, ['ok' => true, 'data' => ['days' => $days]]);
}

function consultasStatsMonthly(array $user): void
{
    $today = new DateTimeImmutable('today');
    $startDate = $today->modify('first day of this month')->format('Y-m-d');
    $endDate = $today->format('Y-m-d');

    $sql = 'SELECT DATE(c.fecha_consulta) AS fecha,
                   COUNT(DISTINCT c.paciente_id) AS pacientes_vistos
            FROM consultas c
            WHERE DATE(c.fecha_consulta) BETWEEN ? AND ?';
    $params = [$startDate, $endDate];

    if (isDoctor($user)) {
        $sql .= ' AND c.doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $sql .= ' GROUP BY DATE(c.fecha_consulta) ORDER BY fecha ASC';
    $rows = fetchAll($sql, $params);

    $byDate = [];
    foreach ($rows as $row) {
        $fecha = (string)($row['fecha'] ?? '');
        if ($fecha === '') continue;
        $byDate[$fecha] = (int)($row['pacientes_vistos'] ?? 0);
    }

    $days = [];
    $cursor = new DateTimeImmutable($startDate);
    while ($cursor->format('Y-m-d') <= $endDate) {
        $fecha = $cursor->format('Y-m-d');
        $days[] = [
            'fecha' => $fecha,
            'pacientes_vistos' => (int)($byDate[$fecha] ?? 0),
        ];
        $cursor = $cursor->modify('+1 day');
    }

    jsonResponse(200, ['ok' => true, 'data' => ['days' => $days]]);
}

function consultasList(array $user): void
{
    $pacienteId = parsePositiveInt($_GET['paciente_id'] ?? null);
    if (!$pacienteId) {
        throw new ApiError(400, 'paciente_id es obligatorio');
    }

    $sql = 'SELECT id, paciente_id, doctor_id, fecha_consulta, motivo, estado
            FROM consultas
            WHERE paciente_id = ?';
    $params = [$pacienteId];

    if (isDoctor($user)) {
        $sql .= ' AND doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $sql .= ' ORDER BY fecha_consulta DESC LIMIT 300';
    $rows = fetchAll($sql, $params);
    jsonResponse(200, ['ok' => true, 'data' => $rows]);
}

function consultasRecent(array $user): void
{
    $limit = (int)($_GET['limit'] ?? 12);
    if ($limit < 1) {
        $limit = 1;
    }
    if ($limit > 50) {
        $limit = 50;
    }

    $sql = 'SELECT c.id, c.paciente_id, c.doctor_id, c.fecha_consulta, c.motivo, c.estado,
                   p.nombres AS paciente_nombres, p.apellidos AS paciente_apellidos,
                   p.tipo_documento AS paciente_tipo_documento, p.numero_documento AS paciente_numero_documento
            FROM consultas c
            INNER JOIN pacientes p ON p.id = c.paciente_id
            WHERE 1=1';
    $params = [];

    if (isDoctor($user)) {
        $sql .= ' AND c.doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $sql .= ' ORDER BY c.fecha_consulta DESC LIMIT ' . $limit;
    $rows = fetchAll($sql, $params);
    jsonResponse(200, ['ok' => true, 'data' => $rows]);
}

function consultasCreate(array $user): void
{
    $body = jsonBody();
    $pacienteId = parsePositiveInt($body['paciente_id'] ?? null);
    if (!$pacienteId) {
        throw new ApiError(400, 'paciente_id invalido');
    }

    $doctorId = parsePositiveInt($user['id'] ?? null);
    if (!$doctorId) {
        throw new ApiError(401, 'Token invalido');
    }

    $fechaConsulta = $body['fecha_consulta'] ?? null;
    $fechaSql = $fechaConsulta ? toMysqlDateTime((string)$fechaConsulta) : null;
    if ($fechaConsulta && !$fechaSql) {
        throw new ApiError(400, 'fecha_consulta invalida');
    }

    executeStatement(
        'INSERT INTO consultas
         (paciente_id, doctor_id, fecha_consulta, motivo, anamnesis, examen_fisico, evaluacion, plan,
          presion_arterial, frecuencia_cardiaca, peso_kg, estatura_m, estado)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
            $pacienteId,
            $doctorId,
            $fechaSql ?? mysqlNow(),
            nullable($body['motivo'] ?? null),
            nullable($body['anamnesis'] ?? null),
            nullable($body['examen_fisico'] ?? null),
            nullable($body['evaluacion'] ?? null),
            nullable($body['plan'] ?? null),
            nullable($body['presion_arterial'] ?? null),
            numericOrNull($body['frecuencia_cardiaca'] ?? null),
            numericOrNull($body['peso_kg'] ?? null),
            numericOrNull($body['estatura_m'] ?? null),
            'abierta',
        ]
    );

    $id = (int)db()->lastInsertId();
    syncLogEntityChange('consulta', $id);
    emitRealtimeEvent('consulta.created', [
        'id' => $id,
        'paciente_id' => $pacienteId,
        'doctor_id' => $doctorId,
        'estado' => 'abierta',
    ]);
    jsonResponse(201, ['ok' => true, 'id' => $id]);
}

function consultasGet(int $id, array $user): void
{
    $sql = 'SELECT * FROM consultas WHERE id = ?';
    $params = [$id];

    if (isDoctor($user)) {
        $sql .= ' AND doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $sql .= ' LIMIT 1';
    $rows = fetchAll($sql, $params);
    if (!$rows) {
        throw new ApiError(404, 'Consulta no existe');
    }

    jsonResponse(200, ['ok' => true, 'data' => $rows[0]]);
}

function consultasCerrar(int $id, array $user): void
{
    $checkSql = 'SELECT id, paciente_id FROM consultas WHERE id = ?';
    $checkParams = [$id];
    if (isDoctor($user)) {
        $checkSql .= ' AND doctor_id = ?';
        $checkParams[] = (int)$user['id'];
    }
    $checkSql .= ' LIMIT 1';
    $current = fetchAll($checkSql, $checkParams);
    if (!$current) {
        throw new ApiError(404, 'Consulta no existe');
    }

    $sql = "UPDATE consultas SET estado = 'cerrada' WHERE id = ?";
    $params = [$id];

    if (isDoctor($user)) {
        $sql .= ' AND doctor_id = ?';
        $params[] = (int)$user['id'];
    }

    $stmt = executeStatement($sql, $params);
    if ($stmt->rowCount() === 0) {
        throw new ApiError(404, 'Consulta no existe');
    }

    syncLogEntityChange('consulta', $id);
    emitRealtimeEvent('consulta.closed', [
        'id' => $id,
        'paciente_id' => (int)$current[0]['paciente_id'],
        'doctor_id' => (int)$user['id'],
        'estado' => 'cerrada',
    ]);
    jsonResponse(200, ['ok' => true]);
}
