<?php
declare(strict_types=1);

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = envValue('DB_HOST', '127.0.0.1');
    $port = envValue('DB_PORT', '3306');
    $name = envValue('DB_NAME', 'doctor');
    $user = envValue('DB_USER', 'root');
    $pass = envValue('DB_PASSWORD', '');

    $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

    return $pdo;
}

function fetchAll(string $sql, array $params = [], ?PDO $pdo = null): array
{
    $conn = $pdo ?? db();
    $stmt = $conn->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll();
}

function executeStatement(string $sql, array $params = [], ?PDO $pdo = null): PDOStatement
{
    $conn = $pdo ?? db();
    $stmt = $conn->prepare($sql);
    $stmt->execute($params);
    return $stmt;
}
