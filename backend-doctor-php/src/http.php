<?php
declare(strict_types=1);

final class ApiError extends RuntimeException
{
    public $status;

    public function __construct(int $status, string $message)
    {
        parent::__construct($message);
        $this->status = $status;
    }
}

function setupCors(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $origins = array_filter(array_map('trim', explode(',', envValue('CORS_ORIGIN', '*'))));
    $allowAny = in_array('*', $origins, true);

    if ($origin !== '') {
        if ($allowAny) {
            header('Access-Control-Allow-Origin: *');
        } elseif (in_array($origin, $origins, true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Access-Control-Allow-Credentials: true');
        } else {
            throw new ApiError(403, 'Origen CORS no permitido');
        }
        header('Vary: Origin');
    } elseif ($allowAny) {
        header('Access-Control-Allow-Origin: *');
    }

    header('Access-Control-Allow-Headers: Authorization, Content-Type');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
}

function getApiPath(): string
{
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

    if (preg_match('#/api/?$#', $uriPath)) {
        return '/';
    }

    $pos = strpos($uriPath, '/api/');
    if ($pos !== false) {
        return substr($uriPath, $pos + 4);
    }

    return $uriPath;
}

function jsonBody(): array
{
    static $cache = null;
    if (is_array($cache)) {
        return $cache;
    }

    $raw = file_get_contents('php://input') ?: '';
    if ($raw === '') {
        $cache = [];
        return $cache;
    }

    $decoded = json_decode($raw, true);
    $cache = is_array($decoded) ? $decoded : [];
    return $cache;
}

function jsonResponse(int $status, array $payload): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
