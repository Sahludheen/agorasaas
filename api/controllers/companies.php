<?php
// Company Management Controller

function handle_list_companies(): void {
    $user = authenticate();
    $db = Database::getInstance();
    [$page, $per_page, $offset] = get_pagination_params();

    $where = ['1=1'];
    $params = [];

    // Role-based access
    $company_ids = get_accessible_company_ids($user);
    if ($company_ids !== null) {
        if (empty($company_ids)) {
            paginated_response([], 0, $page, $per_page);
            return;
        }
        $placeholders = implode(',', array_fill(0, count($company_ids), '?'));
        $where[] = "c.id IN ($placeholders)";
        $params = array_merge($params, $company_ids);
    }

    // Filters
    if (!empty($_GET['status'])) {
        $where[] = 'c.status = ?';
        $params[] = $_GET['status'];
    }
    if (!empty($_GET['search'])) {
        $where[] = '(c.name LIKE ? OR c.email LIKE ?)';
        $search = '%' . $_GET['search'] . '%';
        $params[] = $search;
        $params[] = $search;
    }

    $where_clause = implode(' AND ', $where);

    $count_stmt = $db->prepare("SELECT COUNT(*) FROM companies c WHERE $where_clause");
    $count_stmt->execute($params);
    $total = (int)$count_stmt->fetchColumn();

    $params[] = $per_page;
    $params[] = $offset;
    $stmt = $db->prepare(
        "SELECT c.*,
                (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id) as user_count,
                (SELECT COUNT(*) FROM services s WHERE s.company_id = c.id) as service_count
         FROM companies c
         WHERE $where_clause
         ORDER BY c.created_at DESC
         LIMIT ? OFFSET ?"
    );
    $stmt->execute($params);

    paginated_response($stmt->fetchAll(), $total, $page, $per_page);
}

function handle_get_company(): void {
    $user = authenticate();
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) error_response('Company ID is required', 422);

    // Access check
    $accessible = get_accessible_company_ids($user);
    if ($accessible !== null && !in_array($id, $accessible)) {
        error_response('Access denied', 403);
    }

    $db = Database::getInstance();
    $stmt = $db->prepare(
        'SELECT c.*,
                (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id) as user_count,
                (SELECT COUNT(*) FROM services s WHERE s.company_id = c.id) as service_count
         FROM companies c WHERE c.id = ?'
    );
    $stmt->execute([$id]);
    $company = $stmt->fetch();

    if (!$company) error_response('Company not found', 404);
    success_response($company);
}

function handle_create_company(): void {
    $user = authenticate();
    authorize_minimum_role($user, ROLE_ADMIN);

    $data = get_json_input();
    $errors = validate_required($data, ['name']);
    if ($errors) error_response('Validation failed', 422, $errors);

    $db = Database::getInstance();
    $stmt = $db->prepare(
        'INSERT INTO companies (name, email, phone, address, subscription_plan, subscription_start, subscription_end)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        sanitize_string($data['name']),
        $data['email'] ?? null,
        $data['phone'] ?? null,
        $data['address'] ?? null,
        $data['subscription_plan'] ?? null,
        $data['subscription_start'] ?? null,
        $data['subscription_end'] ?? null,
    ]);

    $id = $db->lastInsertId();
    log_activity($user['id'], 'create_company', 'company', $id);

    $stmt = $db->prepare('SELECT * FROM companies WHERE id = ?');
    $stmt->execute([$id]);
    success_response($stmt->fetch(), 'Company created successfully', 201);
}

function handle_update_company(): void {
    $user = authenticate();
    $data = get_json_input();
    $id = (int)($data['id'] ?? $_GET['id'] ?? 0);
    if (!$id) error_response('Company ID is required', 422);

    // Client Admin can update their own company profile
    if ($user['role'] === ROLE_CLIENT_ADMIN) {
        if ($user['company_id'] != $id) {
            error_response('Access denied', 403);
        }
        // Client Admin can only update limited fields
        $allowed = ['phone', 'address'];
    } else {
        authorize_minimum_role($user, ROLE_ADMIN);
        $allowed = ['name', 'email', 'phone', 'address', 'status', 'subscription_plan', 'subscription_start', 'subscription_end'];
    }

    $updates = [];
    $params = [];
    foreach ($allowed as $field) {
        if (isset($data[$field])) {
            $updates[] = "$field = ?";
            $params[] = $data[$field];
        }
    }

    if (empty($updates)) error_response('No fields to update', 422);

    $params[] = $id;
    $db = Database::getInstance();
    $stmt = $db->prepare('UPDATE companies SET ' . implode(', ', $updates) . ' WHERE id = ?');
    $stmt->execute($params);

    log_activity($user['id'], 'update_company', 'company', $id);

    $stmt = $db->prepare('SELECT * FROM companies WHERE id = ?');
    $stmt->execute([$id]);
    success_response($stmt->fetch(), 'Company updated successfully');
}

function handle_delete_company(): void {
    $user = authenticate();
    authorize($user, [ROLE_SUPER_ADMIN]);

    $id = (int)($_GET['id'] ?? 0);
    if (!$id) error_response('Company ID is required', 422);

    $db = Database::getInstance();
    $stmt = $db->prepare('DELETE FROM companies WHERE id = ?');
    $stmt->execute([$id]);

    log_activity($user['id'], 'delete_company', 'company', $id);
    success_response(null, 'Company deleted successfully');
}
