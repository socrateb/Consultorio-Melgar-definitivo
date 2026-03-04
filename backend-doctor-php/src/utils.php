<?php
declare(strict_types=1);

function parsePositiveInt($value): ?int
{
    if ($value === null || $value === '') {
        return null;
    }
    if (!is_numeric($value)) {
        return null;
    }
    $n = (int)$value;
    return $n > 0 ? $n : null;
}

function requiredText($value): ?string
{
    if (!is_string($value)) {
        return null;
    }
    $v = trim($value);
    return $v !== '' ? $v : null;
}

function nullable($value): ?string
{
    if ($value === null) {
        return null;
    }
    $v = trim((string)$value);
    return $v === '' ? null : $v;
}

function uppercaseText(string $value): string
{
    $trimmed = trim($value);
    if ($trimmed === '') {
        return '';
    }
    if (function_exists('mb_strtoupper')) {
        return mb_strtoupper($trimmed, 'UTF-8');
    }
    return strtoupper($trimmed);
}

function numericOrNull($value)
{
    if ($value === null || $value === '') {
        return null;
    }
    return is_numeric($value) ? (float)$value : null;
}

function toMysqlDateTime(string $value): ?string
{
    $ts = strtotime($value);
    if ($ts === false) {
        return null;
    }
    return date('Y-m-d H:i:s', $ts);
}

function mysqlNow(): string
{
    return date('Y-m-d H:i:s');
}

function isDoctor(array $user): bool
{
    return (($user['rol'] ?? null) === 'doctor');
}
