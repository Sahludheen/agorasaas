<?php
// Authentication Controller

function handle_login(): void {
    $data = get_json_input();
    $errors = validate_required($data, ['email', 'password']);
    if ($errors) {
        error_response('Validation failed', 422, $errors);
    }

    $db = Database::getInstance();
    $stmt = $db->prepare('SELECT * FROM users WHERE email = ?');
    $stmt->execute([$data['email']]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($data['password'], $user['password_hash'])) {
        error_response('Invalid email or password', 401);
    }

    if ($user['status'] !== STATUS_ACTIVE) {
        error_response('Account is ' . $user['status'] . '. Contact your administrator.', 403);
    }

    // Update last login
    $stmt = $db->prepare('UPDATE users SET last_login = NOW() WHERE id = ?');
    $stmt->execute([$user['id']]);

    // Generate tokens
    $access_token = generate_access_token($user);
    $refresh_token = generate_refresh_token();

    // Store refresh token
    $stmt = $db->prepare(
        'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)'
    );
    $stmt->execute([
        $user['id'],
        hash('sha256', $refresh_token),
        date('Y-m-d H:i:s', time() + JWT_REFRESH_EXPIRY),
    ]);

    // Log activity
    log_activity($user['id'], 'login', 'user', $user['id']);

    success_response([
        'access_token' => $access_token,
        'refresh_token' => $refresh_token,
        'token_type' => 'Bearer',
        'expires_in' => JWT_EXPIRY,
        'user' => format_user($user),
    ], 'Login successful');
}

function handle_refresh_token(): void {
    $data = get_json_input();
    if (empty($data['refresh_token'])) {
        error_response('Refresh token is required', 422);
    }

    $db = Database::getInstance();
    $token_hash = hash('sha256', $data['refresh_token']);

    $stmt = $db->prepare(
        'SELECT rt.*, u.* FROM refresh_tokens rt
         JOIN users u ON rt.user_id = u.id
         WHERE rt.token = ? AND rt.expires_at > NOW()'
    );
    $stmt->execute([$token_hash]);
    $result = $stmt->fetch();

    if (!$result) {
        error_response('Invalid or expired refresh token', 401);
    }

    // Delete old refresh token
    $stmt = $db->prepare('DELETE FROM refresh_tokens WHERE token = ?');
    $stmt->execute([$token_hash]);

    // Generate new tokens
    $access_token = generate_access_token($result);
    $new_refresh_token = generate_refresh_token();

    $stmt = $db->prepare(
        'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)'
    );
    $stmt->execute([
        $result['user_id'],
        hash('sha256', $new_refresh_token),
        date('Y-m-d H:i:s', time() + JWT_REFRESH_EXPIRY),
    ]);

    success_response([
        'access_token' => $access_token,
        'refresh_token' => $new_refresh_token,
        'token_type' => 'Bearer',
        'expires_in' => JWT_EXPIRY,
    ]);
}

function handle_logout(): void {
    $user = authenticate();
    $data = get_json_input();

    if (!empty($data['refresh_token'])) {
        $db = Database::getInstance();
        $stmt = $db->prepare('DELETE FROM refresh_tokens WHERE token = ? AND user_id = ?');
        $stmt->execute([hash('sha256', $data['refresh_token']), $user['id']]);
    }

    log_activity($user['id'], 'logout', 'user', $user['id']);
    success_response(null, 'Logged out successfully');
}

function handle_me(): void {
    $user = authenticate();

    $db = Database::getInstance();
    $stmt = $db->prepare(
        'SELECT u.*, c.name as company_name FROM users u
         LEFT JOIN companies c ON u.company_id = c.id
         WHERE u.id = ?'
    );
    $stmt->execute([$user['id']]);
    $full_user = $stmt->fetch();

    success_response(format_user($full_user));
}

function handle_update_profile(): void {
    $user = authenticate();
    $data = get_json_input();

    $allowed = ['name', 'phone'];
    $updates = [];
    $params = [];

    foreach ($allowed as $field) {
        if (isset($data[$field])) {
            $updates[] = "$field = ?";
            $params[] = sanitize_string($data[$field]);
        }
    }

    // Password change
    if (!empty($data['current_password']) && !empty($data['new_password'])) {
        $db = Database::getInstance();
        $stmt = $db->prepare('SELECT password_hash FROM users WHERE id = ?');
        $stmt->execute([$user['id']]);
        $current = $stmt->fetch();

        if (!password_verify($data['current_password'], $current['password_hash'])) {
            error_response('Current password is incorrect', 422);
        }

        if (strlen($data['new_password']) < 8) {
            error_response('New password must be at least 8 characters', 422);
        }

        $updates[] = 'password_hash = ?';
        $params[] = password_hash($data['new_password'], PASSWORD_DEFAULT);
    }

    if (empty($updates)) {
        error_response('No fields to update', 422);
    }

    $params[] = $user['id'];
    $db = Database::getInstance();
    $stmt = $db->prepare('UPDATE users SET ' . implode(', ', $updates) . ' WHERE id = ?');
    $stmt->execute($params);

    log_activity($user['id'], 'update_profile', 'user', $user['id']);
    success_response(null, 'Profile updated successfully');
}

// Helper: format user for response (exclude sensitive fields)
function format_user(array $user): array {
    return [
        'id' => (int)$user['id'],
        'name' => $user['name'],
        'email' => $user['email'],
        'role' => $user['role'],
        'company_id' => $user['company_id'] ? (int)$user['company_id'] : null,
        'company_name' => $user['company_name'] ?? null,
        'phone' => $user['phone'] ?? null,
        'avatar_url' => $user['avatar_url'] ?? null,
        'status' => $user['status'],
        'last_login' => $user['last_login'] ?? null,
        'created_at' => $user['created_at'] ?? null,
    ];
}

// Helper: log activity
function log_activity(int $user_id, string $action, string $entity_type, ?int $entity_id = null, $details = null): void {
    try {
        $db = Database::getInstance();
        $stmt = $db->prepare(
            'INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details, ip_address)
             VALUES (?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $user_id,
            $action,
            $entity_type,
            $entity_id,
            $details ? json_encode($details) : null,
            $_SERVER['REMOTE_ADDR'] ?? null,
        ]);
    } catch (Exception $e) {
        // Don't fail the request if logging fails
    }
}
