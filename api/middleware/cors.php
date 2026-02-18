<?php
// CORS Middleware

function handle_cors(): void {
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '*';

    if (ALLOWED_ORIGINS !== '*') {
        $allowed = array_map('trim', explode(',', ALLOWED_ORIGINS));
        if (!in_array($origin, $allowed)) {
            $origin = $allowed[0];
        }
    }

    header("Access-Control-Allow-Origin: $origin");
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Max-Age: 86400');

    // Handle preflight
    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}
