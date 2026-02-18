<?php
// Staff-Client Assignment Controller

function handle_list_assignments(): void {
    $user = authenticate();
    authorize_minimum_role($user, ROLE_ADMIN);

    $db = Database::getInstance();

    $where = ['1=1'];
    $params = [];

    if (!empty($_GET['staff_id'])) {
        $where[] = 'a.staff_id = ?';
        $params[] = (int)$_GET['staff_id'];
    }
    if (!empty($_GET['company_id'])) {
        $where[] = 'a.company_id = ?';
        $params[] = (int)$_GET['company_id'];
    }

    $where_clause = implode(' AND ', $where);
    $stmt = $db->prepare(
        "SELECT a.*, u.name as staff_name, u.email as staff_email,
                c.name as company_name, ab.name as assigned_by_name
         FROM staff_client_assignments a
         JOIN users u ON a.staff_id = u.id
         JOIN companies c ON a.company_id = c.id
         LEFT JOIN users ab ON a.assigned_by = ab.id
         WHERE $where_clause
         ORDER BY a.assigned_at DESC"
    );
    $stmt->execute($params);
    success_response($stmt->fetchAll());
}

function handle_create_assignment(): void {
    $user = authenticate();
    authorize_minimum_role($user, ROLE_ADMIN);

    $data = get_json_input();
    $errors = validate_required($data, ['staff_id', 'company_id']);
    if ($errors) error_response('Validation failed', 422, $errors);

    $staff_id = (int)$data['staff_id'];
    $company_id = (int)$data['company_id'];

    $db = Database::getInstance();

    // Verify staff exists and has correct role
    $stmt = $db->prepare('SELECT role FROM users WHERE id = ?');
    $stmt->execute([$staff_id]);
    $staff = $stmt->fetch();
    if (!$staff || $staff['role'] !== ROLE_OUR_STAFF) {
        error_response('Invalid staff member. Must be an Our Staff role user.', 422);
    }

    // Verify company exists
    $stmt = $db->prepare('SELECT id FROM companies WHERE id = ?');
    $stmt->execute([$company_id]);
    if (!$stmt->fetch()) {
        error_response('Company not found', 404);
    }

    // Check duplicate
    $stmt = $db->prepare('SELECT id FROM staff_client_assignments WHERE staff_id = ? AND company_id = ?');
    $stmt->execute([$staff_id, $company_id]);
    if ($stmt->fetch()) {
        error_response('Assignment already exists', 409);
    }

    $stmt = $db->prepare(
        'INSERT INTO staff_client_assignments (staff_id, company_id, assigned_by) VALUES (?, ?, ?)'
    );
    $stmt->execute([$staff_id, $company_id, $user['id']]);

    log_activity($user['id'], 'create_assignment', 'assignment', $db->lastInsertId(), [
        'staff_id' => $staff_id,
        'company_id' => $company_id,
    ]);

    success_response(null, 'Staff assigned to company successfully', 201);
}

function handle_delete_assignment(): void {
    $user = authenticate();
    authorize_minimum_role($user, ROLE_ADMIN);

    $id = (int)($_GET['id'] ?? 0);
    if (!$id) error_response('Assignment ID is required', 422);

    $db = Database::getInstance();
    $stmt = $db->prepare('DELETE FROM staff_client_assignments WHERE id = ?');
    $stmt->execute([$id]);

    if ($stmt->rowCount() === 0) {
        error_response('Assignment not found', 404);
    }

    log_activity($user['id'], 'delete_assignment', 'assignment', $id);
    success_response(null, 'Assignment removed successfully');
}
