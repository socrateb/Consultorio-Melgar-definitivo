<?php
declare(strict_types=1);

function pacientesStats(): void
{
    $rows = fetchAll('SELECT COUNT(*) AS total FROM pacientes');
    $total = (int)($rows[0]['total'] ?? 0);
    jsonResponse(200, ['ok' => true, 'data' => ['total' => $total]]);
}

function pacientesFilterConConsultasRaw(): string
{
    if (array_key_exists('con_consultas', $_GET)) {
        return strtolower(trim((string)($_GET['con_consultas'] ?? '')));
    }
    return strtolower(trim((string)($_GET['solo_con_consultas'] ?? '')));
}

function pacientesConConsultasEnabled(): bool
{
    $raw = pacientesFilterConConsultasRaw();
    return in_array($raw, ['1', 'true', 'yes', 'on'], true);
}

function pacientesList(array $user): void
{
    $q = trim((string)($_GET['q'] ?? ''));
    $latestRaw = strtolower(trim((string)($_GET['latest'] ?? '')));
    $latest = in_array($latestRaw, ['1', 'true', 'yes', 'on'], true);
    $conConsultas = pacientesConConsultasEnabled();
    $doctorId = isDoctor($user) ? parsePositiveInt($user['id'] ?? null) : null;

    $where = [];
    $params = [];
    if ($conConsultas) {
        if ($doctorId) {
            $where[] = 'EXISTS (SELECT 1 FROM consultas c WHERE c.paciente_id = p.id AND c.doctor_id = ? LIMIT 1)';
            $params[] = $doctorId;
        } else {
            $where[] = 'EXISTS (SELECT 1 FROM consultas c WHERE c.paciente_id = p.id LIMIT 1)';
        }
    }

    if ($latest) {
        $limit = (int)($_GET['limit'] ?? 1);
        if ($limit < 1) $limit = 1;
        if ($limit > 20) $limit = 20;

        $sql = 'SELECT p.id, p.tipo_documento, p.numero_documento, p.nombres, p.apellidos, p.telefono, p.email
                FROM pacientes p';
        if ($where) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY p.id DESC LIMIT ' . $limit;
        $rows = fetchAll($sql, $params);
        jsonResponse(200, ['ok' => true, 'data' => $rows]);
    }

    if ($q !== '') {
        $like = '%' . $q . '%';
        $searchWhere = ['(p.nombres LIKE ? OR p.apellidos LIKE ? OR p.numero_documento LIKE ?)'];
        $searchParams = [$like, $like, $like];
        if ($where) {
            $searchWhere = array_merge($searchWhere, $where);
            $searchParams = array_merge($searchParams, $params);
        }
        $sql = 'SELECT p.id, p.tipo_documento, p.numero_documento, p.nombres, p.apellidos, p.telefono, p.email
                FROM pacientes p
                WHERE ' . implode(' AND ', $searchWhere) . '
                ORDER BY p.apellidos, p.nombres
                LIMIT 200';
        $rows = fetchAll($sql, $searchParams);
    } else {
        $sql = 'SELECT p.id, p.tipo_documento, p.numero_documento, p.nombres, p.apellidos, p.telefono, p.email
                FROM pacientes p';
        if ($where) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY p.apellidos, p.nombres LIMIT 200';
        $rows = fetchAll($sql, $params);
    }

    jsonResponse(200, ['ok' => true, 'data' => $rows]);
}

function pacientesCreate(): void
{
    $body = jsonBody();
    $tipoDocumento = requiredText($body['tipo_documento'] ?? null);
    $numeroDocumento = requiredText($body['numero_documento'] ?? null);
    $nombres = requiredText($body['nombres'] ?? null);
    $apellidos = requiredText($body['apellidos'] ?? null);

    if (!$tipoDocumento || !$numeroDocumento || !$nombres || !$apellidos) {
        throw new ApiError(400, 'Faltan campos obligatorios');
    }

    $nombresUpper = uppercaseText($nombres);
    $apellidosUpper = uppercaseText($apellidos);

    executeStatement(
        'INSERT INTO pacientes
         (tipo_documento, numero_documento, nombres, apellidos, fecha_nacimiento, sexo, telefono, email, direccion,
          contacto_emergencia_nombre, contacto_emergencia_tel, seguro, notas)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
            trim((string)$body['tipo_documento']),
            trim((string)$body['numero_documento']),
            $nombresUpper,
            $apellidosUpper,
            nullable($body['fecha_nacimiento'] ?? null),
            nullable($body['sexo'] ?? null),
            nullable($body['telefono'] ?? null),
            nullable($body['email'] ?? null),
            nullable($body['direccion'] ?? null),
            nullable($body['contacto_emergencia_nombre'] ?? null),
            nullable($body['contacto_emergencia_tel'] ?? null),
            nullable($body['seguro'] ?? null),
            nullable($body['notas'] ?? null),
        ]
    );

    $id = (int)db()->lastInsertId();
    syncLogEntityChange('paciente', $id);
    emitRealtimeEvent('paciente.created', [
        'id' => $id,
        'tipo_documento' => trim((string)$body['tipo_documento']),
        'numero_documento' => trim((string)$body['numero_documento']),
        'nombres' => $nombresUpper,
        'apellidos' => $apellidosUpper,
    ]);
    jsonResponse(201, ['ok' => true, 'id' => $id]);
}

function pacientesGet(int $id): void
{
    $rows = fetchAll('SELECT * FROM pacientes WHERE id = ? LIMIT 1', [$id]);
    if (!$rows) {
        throw new ApiError(404, 'Paciente no existe');
    }

    $antecedentes = fetchAll(
        'SELECT * FROM antecedentes_medicos WHERE paciente_id = ? LIMIT 1',
        [$id]
    );

    jsonResponse(200, [
        'ok' => true,
        'data' => [
            'paciente' => $rows[0],
            'antecedentes' => $antecedentes[0] ?? null,
        ],
    ]);
}

function pacientesUpdate(int $id): void
{
    $body = jsonBody();
    $tipoDocumento = requiredText($body['tipo_documento'] ?? null);
    $numeroDocumento = requiredText($body['numero_documento'] ?? null);
    $nombres = requiredText($body['nombres'] ?? null);
    $apellidos = requiredText($body['apellidos'] ?? null);

    if (!$tipoDocumento || !$numeroDocumento || !$nombres || !$apellidos) {
        throw new ApiError(400, 'tipo_documento, numero_documento, nombres y apellidos son obligatorios');
    }

    $nombresUpper = uppercaseText($nombres);
    $apellidosUpper = uppercaseText($apellidos);

    $exists = fetchAll('SELECT id FROM pacientes WHERE id = ? LIMIT 1', [$id]);
    if (!$exists) {
        throw new ApiError(404, 'Paciente no existe');
    }

    executeStatement(
        'UPDATE pacientes SET
          tipo_documento=?, numero_documento=?, nombres=?, apellidos=?,
          fecha_nacimiento=?, sexo=?, telefono=?, email=?, direccion=?,
          contacto_emergencia_nombre=?, contacto_emergencia_tel=?, seguro=?, notas=?
         WHERE id=?',
        [
            trim((string)$body['tipo_documento']),
            trim((string)$body['numero_documento']),
            $nombresUpper,
            $apellidosUpper,
            nullable($body['fecha_nacimiento'] ?? null),
            nullable($body['sexo'] ?? null),
            nullable($body['telefono'] ?? null),
            nullable($body['email'] ?? null),
            nullable($body['direccion'] ?? null),
            nullable($body['contacto_emergencia_nombre'] ?? null),
            nullable($body['contacto_emergencia_tel'] ?? null),
            nullable($body['seguro'] ?? null),
            nullable($body['notas'] ?? null),
            $id,
        ]
    );

    syncLogEntityChange('paciente', $id);
    emitRealtimeEvent('paciente.updated', [
        'id' => $id,
        'tipo_documento' => trim((string)$body['tipo_documento']),
        'numero_documento' => trim((string)$body['numero_documento']),
        'nombres' => $nombresUpper,
        'apellidos' => $apellidosUpper,
    ]);
    jsonResponse(200, ['ok' => true]);
}
