<?php
// Service Management Controller

function handle_list_services(): void {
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
        $where[] = "s.company_id IN ($placeholders)";
        $params = array_merge($params, $company_ids);
    }

    // Filters
    if (!empty($_GET['company_id'])) {
        $where[] = 's.company_id = ?';
        $params[] = (int)$_GET['company_id'];
    }
    if (!empty($_GET['category_id'])) {
        $where[] = 's.category_id = ?';
        $params[] = (int)$_GET['category_id'];
    }
    if (!empty($_GET['status'])) {
        $where[] = 's.status = ?';
        $params[] = $_GET['status'];
    }
    if (!empty($_GET['search'])) {
        $where[] = '(s.name LIKE ? OR s.description LIKE ?)';
        $search = '%' . $_GET['search'] . '%';
        $params[] = $search;
        $params[] = $search;
    }
    // Expiring soon filter
    if (!empty($_GET['expiring_days'])) {
        $days = (int)$_GET['expiring_days'];
        $where[] = "s.expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)";
        $params[] = $days;
    }

    $where_clause = implode(' AND ', $where);

    $count_stmt = $db->prepare("SELECT COUNT(*) FROM services s WHERE $where_clause");
    $count_stmt->execute($params);
    $total = (int)$count_stmt->fetchColumn();

    $params[] = $per_page;
    $params[] = $offset;
    $stmt = $db->prepare(
        "SELECT s.*, c.name as company_name, sc.name as category_name,
                u.name as created_by_name
         FROM services s
         LEFT JOIN companies c ON s.company_id = c.id
         LEFT JOIN service_categories sc ON s.category_id = sc.id
         LEFT JOIN users u ON s.created_by = u.id
         WHERE $where_clause
         ORDER BY s.created_at DESC
         LIMIT ? OFFSET ?"
    );
    $stmt->execute($params);

    paginated_response($stmt->fetchAll(), $total, $page, $per_page);
}

function handle_get_service(): void {
    $user = authenticate();
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) error_response('Service ID is required', 422);

    $db = Database::getInstance();
    $stmt = $db->prepare(
        'SELECT s.*, c.name as company_name, sc.name as category_name,
                u.name as created_by_name
         FROM services s
         LEFT JOIN companies c ON s.company_id = c.id
         LEFT JOIN service_categories sc ON s.category_id = sc.id
         LEFT JOIN users u ON s.created_by = u.id
         WHERE s.id = ?'
    );
    $stmt->execute([$id]);
    $service = $stmt->fetch();

    if (!$service) error_response('Service not found', 404);

    // Access check
    $accessible = get_accessible_company_ids($user);
    if ($accessible !== null && !in_array($service['company_id'], $accessible)) {
        error_response('Access denied', 403);
    }

    success_response($service);
}

function handle_create_service(): void {
    $user = authenticate();
    authorize_minimum_role($user, ROLE_OUR_STAFF);

    $data = get_json_input();
    $errors = validate_required($data, ['name', 'company_id']);
    if ($errors) error_response('Validation failed', 422, $errors);

    $company_id = (int)$data['company_id'];

    // Access check
    if ($user['role'] === ROLE_OUR_STAFF && !staff_has_company_access($user['id'], $company_id)) {
        error_response('You do not have access to this company', 403);
    }

    $db = Database::getInstance();
    $stmt = $db->prepare(
        'INSERT INTO services (company_id, category_id, name, description, status, start_date, expiry_date, renewal_date, cost, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $company_id,
        $data['category_id'] ?? null,
        sanitize_string($data['name']),
        $data['description'] ?? null,
        $data['status'] ?? 'active',
        $data['start_date'] ?? null,
        $data['expiry_date'] ?? null,
        $data['renewal_date'] ?? null,
        $data['cost'] ?? null,
        $data['notes'] ?? null,
        $user['id'],
    ]);

    $id = $db->lastInsertId();
    log_activity($user['id'], 'create_service', 'service', $id);

    $stmt = $db->prepare(
        'SELECT s.*, c.name as company_name FROM services s
         LEFT JOIN companies c ON s.company_id = c.id WHERE s.id = ?'
    );
    $stmt->execute([$id]);
    success_response($stmt->fetch(), 'Service created successfully', 201);
}

function handle_update_service(): void {
    $user = authenticate();
    $data = get_json_input();
    $id = (int)($data['id'] ?? $_GET['id'] ?? 0);
    if (!$id) error_response('Service ID is required', 422);

    $db = Database::getInstance();
    $stmt = $db->prepare('SELECT * FROM services WHERE id = ?');
    $stmt->execute([$id]);
    $service = $stmt->fetch();
    if (!$service) error_response('Service not found', 404);

    // Access check based on role
    switch ($user['role']) {
        case ROLE_SUPER_ADMIN:
        case ROLE_ADMIN:
            $allowed = ['name', 'description', 'category_id', 'status', 'start_date', 'expiry_date', 'renewal_date', 'cost', 'notes'];
            break;
        case ROLE_OUR_STAFF:
            if (!staff_has_company_access($user['id'], $service['company_id'])) {
                error_response('Access denied', 403);
            }
            $allowed = ['name', 'description', 'status', 'start_date', 'expiry_date', 'renewal_date', 'notes'];
            break;
        case ROLE_CLIENT_STAFF:
            $accessible = get_accessible_company_ids($user);
            if (!in_array($service['company_id'], $accessible ?? [])) {
                error_response('Access denied', 403);
            }
            $allowed = ['notes']; // Limited update
            break;
        default:
            error_response('Insufficient permissions', 403);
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
    $stmt = $db->prepare('UPDATE services SET ' . implode(', ', $updates) . ' WHERE id = ?');
    $stmt->execute($params);

    log_activity($user['id'], 'update_service', 'service', $id);
    success_response(null, 'Service updated successfully');
}

function handle_delete_service(): void {
    $user = authenticate();
    authorize_minimum_role($user, ROLE_ADMIN);

    $id = (int)($_GET['id'] ?? 0);
    if (!$id) error_response('Service ID is required', 422);

    $db = Database::getInstance();
    $stmt = $db->prepare('DELETE FROM services WHERE id = ?');
    $stmt->execute([$id]);

    log_activity($user['id'], 'delete_service', 'service', $id);
    success_response(null, 'Service deleted successfully');
}

// Service Categories
function handle_list_categories(): void {
    authenticate();
    $db = Database::getInstance();
    $stmt = $db->prepare('SELECT * FROM service_categories ORDER BY name');
    $stmt->execute();
    success_response($stmt->fetchAll());
}

function handle_create_category(): void {
    $user = authenticate();
    authorize_minimum_role($user, ROLE_ADMIN);

    $data = get_json_input();
    $errors = validate_required($data, ['name']);
    if ($errors) error_response('Validation failed', 422, $errors);

    $db = Database::getInstance();
    $stmt = $db->prepare('INSERT INTO service_categories (name, description) VALUES (?, ?)');
    $stmt->execute([sanitize_string($data['name']), $data['description'] ?? null]);

    $id = $db->lastInsertId();
    $stmt = $db->prepare('SELECT * FROM service_categories WHERE id = ?');
    $stmt->execute([$id]);
    success_response($stmt->fetch(), 'Category created successfully', 201);
}
