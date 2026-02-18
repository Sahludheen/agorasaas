<?php
// User Management Controller

function handle_list_users(): void {
    $user = authenticate();
    authorize_minimum_role($user, ROLE_OUR_STAFF);

    $db = Database::getInstance();
    [$page, $per_page, $offset] = get_pagination_params();

    $where = ['1=1'];
    $params = [];

    // Role-based filtering
    switch ($user['role']) {
        case ROLE_SUPER_ADMIN:
            // Can see all users
            break;
        case ROLE_ADMIN:
            // Can see all except super admins
            $where[] = "u.role != 'super_admin'";
            break;
        case ROLE_OUR_STAFF:
            // Can see client staff/admin of assigned companies only
            $where[] = "u.role IN ('client_admin', 'client_staff')";
            $company_ids = get_accessible_company_ids($user);
            if (empty($company_ids)) {
                success_response([]);
                return;
            }
            $placeholders = implode(',', array_fill(0, count($company_ids), '?'));
            $where[] = "u.company_id IN ($placeholders)";
            $params = array_merge($params, $company_ids);
            break;
        case ROLE_CLIENT_ADMIN:
            // Can see client staff in their company
            $where[] = "u.company_id = ? AND u.role = 'client_staff'";
            $params[] = $user['company_id'];
            break;
        default:
            error_response('Insufficient permissions', 403);
    }

    // Optional filters from query params
    if (!empty($_GET['role']) && validate_role($_GET['role'])) {
        $where[] = 'u.role = ?';
        $params[] = $_GET['role'];
    }
    if (!empty($_GET['status'])) {
        $where[] = 'u.status = ?';
        $params[] = $_GET['status'];
    }
    if (!empty($_GET['company_id'])) {
        $where[] = 'u.company_id = ?';
        $params[] = (int)$_GET['company_id'];
    }
    if (!empty($_GET['search'])) {
        $where[] = '(u.name LIKE ? OR u.email LIKE ?)';
        $search = '%' . $_GET['search'] . '%';
        $params[] = $search;
        $params[] = $search;
    }

    $where_clause = implode(' AND ', $where);

    // Count total
    $count_stmt = $db->prepare("SELECT COUNT(*) FROM users u WHERE $where_clause");
    $count_stmt->execute($params);
    $total = (int)$count_stmt->fetchColumn();

    // Fetch users
    $params[] = $per_page;
    $params[] = $offset;
    $stmt = $db->prepare(
        "SELECT u.*, c.name as company_name
         FROM users u
         LEFT JOIN companies c ON u.company_id = c.id
         WHERE $where_clause
         ORDER BY u.created_at DESC
         LIMIT ? OFFSET ?"
    );
    $stmt->execute($params);
    $users = array_map('format_user', $stmt->fetchAll());

    paginated_response($users, $total, $page, $per_page);
}

function handle_get_user(): void {
    $user = authenticate();
    $target_id = (int)($_GET['id'] ?? 0);

    if (!$target_id) {
        error_response('User ID is required', 422);
    }

    $db = Database::getInstance();
    $stmt = $db->prepare(
        'SELECT u.*, c.name as company_name FROM users u
         LEFT JOIN companies c ON u.company_id = c.id
         WHERE u.id = ?'
    );
    $stmt->execute([$target_id]);
    $target = $stmt->fetch();

    if (!$target) {
        error_response('User not found', 404);
    }

    // Access check
    verify_user_access($user, $target);

    success_response(format_user($target));
}

function handle_create_user(): void {
    $user = authenticate();
    $data = get_json_input();

    $errors = validate_required($data, ['name', 'email', 'password', 'role']);
    if ($errors) {
        error_response('Validation failed', 422, $errors);
    }

    if (!validate_email($data['email'])) {
        error_response('Invalid email address', 422);
    }

    if (!validate_role($data['role'])) {
        error_response('Invalid role', 422);
    }

    if (strlen($data['password']) < 8) {
        error_response('Password must be at least 8 characters', 422);
    }

    // Permission checks based on role hierarchy
    $target_role = $data['role'];

    // Check if the creator can create this role
    switch ($user['role']) {
        case ROLE_SUPER_ADMIN:
            // Can create any role
            break;
        case ROLE_ADMIN:
            if ($target_role === ROLE_SUPER_ADMIN) {
                error_response('Cannot create Super Admin accounts', 403);
            }
            break;
        case ROLE_OUR_STAFF:
            if (!in_array($target_role, [ROLE_CLIENT_ADMIN, ROLE_CLIENT_STAFF])) {
                error_response('You can only create Client Admin or Client Staff accounts', 403);
            }
            break;
        case ROLE_CLIENT_ADMIN:
            if ($target_role !== ROLE_CLIENT_STAFF) {
                error_response('You can only create Client Staff accounts', 403);
            }
            break;
        default:
            error_response('You do not have permission to create users', 403);
    }

    // Client roles must have a company
    if (in_array($target_role, CLIENT_ROLES)) {
        if (empty($data['company_id'])) {
            // Client Admin creating staff - use their own company
            if ($user['role'] === ROLE_CLIENT_ADMIN) {
                $data['company_id'] = $user['company_id'];
            } else {
                error_response('Company ID is required for client roles', 422);
            }
        }

        // Verify company access for our_staff
        if ($user['role'] === ROLE_OUR_STAFF) {
            if (!staff_has_company_access($user['id'], (int)$data['company_id'])) {
                error_response('You do not have access to this company', 403);
            }
        }
    }

    $db = Database::getInstance();

    // Check email uniqueness
    $stmt = $db->prepare('SELECT id FROM users WHERE email = ?');
    $stmt->execute([$data['email']]);
    if ($stmt->fetch()) {
        error_response('Email already exists', 409);
    }

    // Create user
    $stmt = $db->prepare(
        'INSERT INTO users (name, email, password_hash, role, company_id, phone, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        sanitize_string($data['name']),
        $data['email'],
        password_hash($data['password'], PASSWORD_DEFAULT),
        $target_role,
        in_array($target_role, CLIENT_ROLES) ? ($data['company_id'] ?? null) : null,
        sanitize_string($data['phone'] ?? ''),
        STATUS_ACTIVE,
        $user['id'],
    ]);

    $new_id = $db->lastInsertId();
    log_activity($user['id'], 'create_user', 'user', $new_id, ['role' => $target_role]);

    // Fetch created user
    $stmt = $db->prepare(
        'SELECT u.*, c.name as company_name FROM users u
         LEFT JOIN companies c ON u.company_id = c.id WHERE u.id = ?'
    );
    $stmt->execute([$new_id]);
    $new_user = $stmt->fetch();

    success_response(format_user($new_user), 'User created successfully', 201);
}

function handle_update_user(): void {
    $user = authenticate();
    $data = get_json_input();
    $target_id = (int)($data['id'] ?? $_GET['id'] ?? 0);

    if (!$target_id) {
        error_response('User ID is required', 422);
    }

    $db = Database::getInstance();
    $stmt = $db->prepare('SELECT * FROM users WHERE id = ?');
    $stmt->execute([$target_id]);
    $target = $stmt->fetch();

    if (!$target) {
        error_response('User not found', 404);
    }

    // Cannot edit yourself through this endpoint
    if ($target['id'] == $user['id']) {
        error_response('Use the profile endpoint to update your own account', 422);
    }

    // Permission check
    if (!can_manage_role($user['role'], $target['role'])) {
        error_response('You do not have permission to edit this user', 403);
    }

    $allowed = ['name', 'phone', 'status'];
    $updates = [];
    $params = [];

    foreach ($allowed as $field) {
        if (isset($data[$field])) {
            $updates[] = "$field = ?";
            $params[] = sanitize_string($data[$field]);
        }
    }

    // Role change (only by super admin and admin)
    if (isset($data['role']) && $data['role'] !== $target['role']) {
        if (!in_array($user['role'], [ROLE_SUPER_ADMIN, ROLE_ADMIN])) {
            error_response('Only Super Admin and Admin can change roles', 403);
        }
        if (!can_manage_role($user['role'], $data['role'])) {
            error_response('Cannot assign a role equal to or above your own', 403);
        }
        $updates[] = 'role = ?';
        $params[] = $data['role'];
    }

    // Company change
    if (isset($data['company_id'])) {
        if (!in_array($user['role'], [ROLE_SUPER_ADMIN, ROLE_ADMIN])) {
            error_response('Only Super Admin and Admin can change company assignment', 403);
        }
        $updates[] = 'company_id = ?';
        $params[] = $data['company_id'] ?: null;
    }

    // Password reset
    if (!empty($data['password'])) {
        if (strlen($data['password']) < 8) {
            error_response('Password must be at least 8 characters', 422);
        }
        $updates[] = 'password_hash = ?';
        $params[] = password_hash($data['password'], PASSWORD_DEFAULT);
    }

    if (empty($updates)) {
        error_response('No fields to update', 422);
    }

    $params[] = $target_id;
    $stmt = $db->prepare('UPDATE users SET ' . implode(', ', $updates) . ' WHERE id = ?');
    $stmt->execute($params);

    log_activity($user['id'], 'update_user', 'user', $target_id);

    $stmt = $db->prepare(
        'SELECT u.*, c.name as company_name FROM users u
         LEFT JOIN companies c ON u.company_id = c.id WHERE u.id = ?'
    );
    $stmt->execute([$target_id]);
    success_response(format_user($stmt->fetch()), 'User updated successfully');
}

function handle_delete_user(): void {
    $user = authenticate();
    $target_id = (int)($_GET['id'] ?? 0);

    if (!$target_id) {
        error_response('User ID is required', 422);
    }

    if ($target_id == $user['id']) {
        error_response('Cannot delete your own account', 422);
    }

    $db = Database::getInstance();
    $stmt = $db->prepare('SELECT * FROM users WHERE id = ?');
    $stmt->execute([$target_id]);
    $target = $stmt->fetch();

    if (!$target) {
        error_response('User not found', 404);
    }

    if (!can_manage_role($user['role'], $target['role'])) {
        error_response('You do not have permission to delete this user', 403);
    }

    $stmt = $db->prepare('DELETE FROM users WHERE id = ?');
    $stmt->execute([$target_id]);

    log_activity($user['id'], 'delete_user', 'user', $target_id, ['deleted_email' => $target['email']]);
    success_response(null, 'User deleted successfully');
}

// Verify that the requesting user can access the target user's data
function verify_user_access(array $user, array $target): void {
    // Can always see own profile
    if ($user['id'] == $target['id']) return;

    switch ($user['role']) {
        case ROLE_SUPER_ADMIN:
            return; // Access all
        case ROLE_ADMIN:
            if ($target['role'] === ROLE_SUPER_ADMIN) {
                error_response('Access denied', 403);
            }
            return;
        case ROLE_OUR_STAFF:
            if (!in_array($target['role'], CLIENT_ROLES)) {
                error_response('Access denied', 403);
            }
            if ($target['company_id'] && !staff_has_company_access($user['id'], $target['company_id'])) {
                error_response('Access denied', 403);
            }
            return;
        case ROLE_CLIENT_ADMIN:
            if ($target['role'] !== ROLE_CLIENT_STAFF || $target['company_id'] != $user['company_id']) {
                error_response('Access denied', 403);
            }
            return;
        default:
            error_response('Access denied', 403);
    }
}
