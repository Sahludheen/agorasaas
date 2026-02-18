<?php
// Simple JWT implementation (no external dependencies for shared hosting)

function base64url_encode($data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64url_decode($data): string {
    return base64_decode(strtr($data, '-_', '+/'));
}

function jwt_encode(array $payload): string {
    $header = ['typ' => 'JWT', 'alg' => 'HS256'];
    $segments = [];
    $segments[] = base64url_encode(json_encode($header));
    $segments[] = base64url_encode(json_encode($payload));
    $signing_input = implode('.', $segments);
    $signature = hash_hmac('sha256', $signing_input, JWT_SECRET, true);
    $segments[] = base64url_encode($signature);
    return implode('.', $segments);
}

function jwt_decode(string $token): ?array {
    $parts = explode('.', $token);
    if (count($parts) !== 3) {
        return null;
    }

    [$header_b64, $payload_b64, $signature_b64] = $parts;

    $signature = base64url_decode($signature_b64);
    $expected = hash_hmac('sha256', "$header_b64.$payload_b64", JWT_SECRET, true);

    if (!hash_equals($expected, $signature)) {
        return null;
    }

    $payload = json_decode(base64url_decode($payload_b64), true);
    if (!$payload) {
        return null;
    }

    // Check expiration
    if (isset($payload['exp']) && $payload['exp'] < time()) {
        return null;
    }

    return $payload;
}

function generate_access_token(array $user): string {
    return jwt_encode([
        'sub' => $user['id'],
        'email' => $user['email'],
        'role' => $user['role'],
        'company_id' => $user['company_id'] ?? null,
        'iat' => time(),
        'exp' => time() + JWT_EXPIRY,
    ]);
}

function generate_refresh_token(): string {
    return bin2hex(random_bytes(32));
}
