<?php
// Authentication & Authorization Middleware

function authenticate(): array {
    $headers = getallheaders();
    $auth_header = $headers['Authorization'] ?? $headers['authorization'] ?? '';

    if (!preg_match('/^Bearer\s+(.+)$/i', $auth_header, $matches)) {
        error_response('Authentication required', 401);
    }

    $payload = jwt_decode($matches[1]);
    if (!$payload) {
        error_response('Invalid or expired token', 401);
    }

    // Fetch fresh user data
    $db = Database::getInstance();
    $stmt = $db->prepare('SELECT id, name, email, role, company_id, status FROM users WHERE id = ?');
    $stmt->execute([$payload['sub']]);
    $user = $stmt->fetch();

    if (!$user) {
        error_response('User not found', 401);
    }

    if ($user['status'] !== STATUS_ACTIVE) {
        error_response('Account is ' . $user['status'], 403);
    }

    return $user;
}

function authorize(array $user, array $allowed_roles): void {
    if (!in_array($user['role'], $allowed_roles)) {
        error_response('Insufficient permissions', 403);
    }
}

function authorize_minimum_role(array $user, string $minimum_role): void {
    $user_level = ROLE_HIERARCHY[$user['role']] ?? 0;
    $required_level = ROLE_HIERARCHY[$minimum_role] ?? PHP_INT_MAX;

    if ($user_level < $required_level) {
        error_response('Insufficient permissions', 403);
    }
}

// Check if user can manage the target role
function can_manage_role(string $manager_role, string $target_role): bool {
    $manager_level = ROLE_HIERARCHY[$manager_role] ?? 0;
    $target_level = ROLE_HIERARCHY[$target_role] ?? PHP_INT_MAX;
    return $manager_level > $target_level;
}

// Check if staff has access to a specific company
function staff_has_company_access(int $staff_id, int $company_id): bool {
    $db = Database::getInstance();
    $stmt = $db->prepare(
        'SELECT COUNT(*) FROM staff_client_assignments WHERE staff_id = ? AND company_id = ?'
    );
    $stmt->execute([$staff_id, $company_id]);
    return $stmt->fetchColumn() > 0;
}

// Get companies accessible by a user based on their role
function get_accessible_company_ids(array $user): ?array {
    // Super Admin and Admin can access all companies
    if (in_array($user['role'], [ROLE_SUPER_ADMIN, ROLE_ADMIN])) {
        return null; // null means all companies
    }

    // Our Staff can only access assigned companies
    if ($user['role'] === ROLE_OUR_STAFF) {
        $db = Database::getInstance();
        $stmt = $db->prepare('SELECT company_id FROM staff_client_assignments WHERE staff_id = ?');
        $stmt->execute([$user['id']]);
        return $stmt->fetchAll(PDO::FETCH_COLUMN);
    }

    // Client Admin and Client Staff can only access their own company
    if ($user['company_id']) {
        return [$user['company_id']];
    }

    return [];
}
