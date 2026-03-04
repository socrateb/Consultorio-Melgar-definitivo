<?php
declare(strict_types=1);

if (!function_exists('startsWith')) {
    function startsWith($text, $prefix)
    {
        return strncmp((string)$text, (string)$prefix, strlen((string)$prefix)) === 0;
    }
}

if (!function_exists('endsWith')) {
    function endsWith($text, $suffix)
    {
        $text = (string)$text;
        $suffix = (string)$suffix;
        if ($suffix === '') {
            return true;
        }
        return substr($text, -strlen($suffix)) === $suffix;
    }
}

function loadEnv(string $file): void
{
    if (!is_file($file)) {
        return;
    }

    $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }

    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '' || startsWith($line, '#')) {
            continue;
        }

        $pos = strpos($line, '=');
        if ($pos === false) {
            continue;
        }

        $key = trim(substr($line, 0, $pos));
        $value = trim(substr($line, $pos + 1));
        if ($key === '') {
            continue;
        }

        if (
            (startsWith($value, '"') && endsWith($value, '"')) ||
            (startsWith($value, "'") && endsWith($value, "'"))
        ) {
            $value = substr($value, 1, -1);
        }

        $_ENV[$key] = $value;
        putenv("{$key}={$value}");
    }
}

function envValue(string $key, string $default = ''): string
{
    $v = $_ENV[$key] ?? getenv($key);
    if ($v === false || $v === null || $v === '') {
        return $default;
    }
    return (string)$v;
}
