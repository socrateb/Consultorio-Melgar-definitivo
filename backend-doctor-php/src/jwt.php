<?php
declare(strict_types=1);

function createJwt(array $payload, string $secret, string $expiresSpec): string
{
    $header = ['alg' => 'HS256', 'typ' => 'JWT'];
    $now = time();
    $exp = $now + parseDurationSeconds($expiresSpec);

    $body = $payload;
    $body['iat'] = $now;
    $body['exp'] = $exp;

    $h = base64UrlEncode((string)json_encode($header, JSON_UNESCAPED_SLASHES));
    $p = base64UrlEncode((string)json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    $s = base64UrlEncode(hash_hmac('sha256', $h . '.' . $p, $secret, true));

    return $h . '.' . $p . '.' . $s;
}

function verifyJwt(string $token, string $secret): ?array
{
    $parts = explode('.', $token);
    if (count($parts) !== 3) {
        return null;
    }

    [$h, $p, $s] = $parts;
    $expected = base64UrlEncode(hash_hmac('sha256', $h . '.' . $p, $secret, true));
    if (!hash_equals($expected, $s)) {
        return null;
    }

    $payloadJson = base64UrlDecode($p);
    if ($payloadJson === null) {
        return null;
    }

    $payload = json_decode($payloadJson, true);
    if (!is_array($payload)) {
        return null;
    }

    $exp = $payload['exp'] ?? null;
    if (!is_int($exp) && !is_numeric($exp)) {
        return null;
    }
    if ((int)$exp < time()) {
        return null;
    }

    return $payload;
}

function parseDurationSeconds(string $value): int
{
    $v = trim($value);
    if ($v === '') {
        return 8 * 3600;
    }

    if (ctype_digit($v)) {
        return max(1, (int)$v);
    }

    if (!preg_match('/^(\d+)\s*([smhd])$/i', $v, $m)) {
        return 8 * 3600;
    }

    $n = (int)$m[1];
    $u = strtolower($m[2]);
    switch ($u) {
        case 's':
            return $n;
        case 'm':
            return $n * 60;
        case 'h':
            return $n * 3600;
        case 'd':
            return $n * 86400;
        default:
            return 8 * 3600;
    }
}

function base64UrlEncode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64UrlDecode(string $data): ?string
{
    $remainder = strlen($data) % 4;
    if ($remainder > 0) {
        $data .= str_repeat('=', 4 - $remainder);
    }

    $decoded = base64_decode(strtr($data, '-_', '+/'), true);
    return $decoded === false ? null : $decoded;
}
