<?php
// Dashboard & Reports Controller

function handle_dashboard(): void {
    $user = authenticate();
    $db = Database::getInstance();
    $data = [];

    switch ($user['role']) {
        case ROLE_SUPER_ADMIN:
        case ROLE_ADMIN:
            // System-wide stats
            $data['total_companies'] = (int)$db->query('SELECT COUNT(*) FROM companies')->fetchColumn();
            $data['active_companies'] = (int)$db->query("SELECT COUNT(*) FROM companies WHERE status = 'active'")->fetchColumn();
            $data['total_users'] = (int)$db->query('SELECT COUNT(*) FROM users')->fetchColumn();
            $data['total_services'] = (int)$db->query('SELECT COUNT(*) FROM services')->fetchColumn();
            $data['active_services'] = (int)$db->query("SELECT COUNT(*) FROM services WHERE status = 'active'")->fetchColumn();
            $data['expiring_soon'] = (int)$db->query(
                "SELECT COUNT(*) FROM services WHERE expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)"
            )->fetchColumn();

            // Users by role
            $stmt = $db->query('SELECT role, COUNT(*) as count FROM users GROUP BY role');
            $data['users_by_role'] = $stmt->fetchAll();

            // Recent activity
            $stmt = $db->query(
                'SELECT al.*, u.name as user_name FROM activity_logs al
                 LEFT JOIN users u ON al.user_id = u.id
                 ORDER BY al.created_at DESC LIMIT 10'
            );
            $data['recent_activity'] = $stmt->fetchAll();
            break;

        case ROLE_OUR_STAFF:
            $company_ids = get_accessible_company_ids($user);
            if (!empty($company_ids)) {
                $placeholders = implode(',', array_fill(0, count($company_ids), '?'));

                $stmt = $db->prepare("SELECT COUNT(*) FROM companies WHERE id IN ($placeholders)");
                $stmt->execute($company_ids);
                $data['assigned_companies'] = (int)$stmt->fetchColumn();

                $stmt = $db->prepare("SELECT COUNT(*) FROM services WHERE company_id IN ($placeholders)");
                $stmt->execute($company_ids);
                $data['total_services'] = (int)$stmt->fetchColumn();

                $stmt = $db->prepare(
                    "SELECT COUNT(*) FROM services WHERE company_id IN ($placeholders)
                     AND expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)"
                );
                $stmt->execute($company_ids);
                $data['expiring_soon'] = (int)$stmt->fetchColumn();

                $stmt = $db->prepare(
                    "SELECT COUNT(*) FROM users WHERE company_id IN ($placeholders) AND role IN ('client_admin', 'client_staff')"
                );
                $stmt->execute($company_ids);
                $data['client_users'] = (int)$stmt->fetchColumn();
            } else {
                $data['assigned_companies'] = 0;
                $data['total_services'] = 0;
                $data['expiring_soon'] = 0;
                $data['client_users'] = 0;
            }
            break;

        case ROLE_CLIENT_ADMIN:
            $cid = $user['company_id'];
            $stmt = $db->prepare("SELECT COUNT(*) FROM users WHERE company_id = ? AND role = 'client_staff'");
            $stmt->execute([$cid]);
            $data['staff_count'] = (int)$stmt->fetchColumn();

            $stmt = $db->prepare("SELECT COUNT(*) FROM services WHERE company_id = ?");
            $stmt->execute([$cid]);
            $data['total_services'] = (int)$stmt->fetchColumn();

            $stmt = $db->prepare("SELECT COUNT(*) FROM services WHERE company_id = ? AND status = 'active'");
            $stmt->execute([$cid]);
            $data['active_services'] = (int)$stmt->fetchColumn();

            $stmt = $db->prepare(
                "SELECT COUNT(*) FROM services WHERE company_id = ?
                 AND expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)"
            );
            $stmt->execute([$cid]);
            $data['expiring_soon'] = (int)$stmt->fetchColumn();
            break;

        case ROLE_CLIENT_STAFF:
            $cid = $user['company_id'];
            $stmt = $db->prepare("SELECT COUNT(*) FROM services WHERE company_id = ?");
            $stmt->execute([$cid]);
            $data['total_services'] = (int)$stmt->fetchColumn();

            $stmt = $db->prepare("SELECT COUNT(*) FROM services WHERE company_id = ? AND status = 'active'");
            $stmt->execute([$cid]);
            $data['active_services'] = (int)$stmt->fetchColumn();
            break;
    }

    success_response($data);
}

function handle_reports(): void {
    $user = authenticate();
    authorize_minimum_role($user, ROLE_OUR_STAFF);

    $report_type = $_GET['type'] ?? 'overview';
    $db = Database::getInstance();

    switch ($report_type) {
        case 'expiring_services':
            $days = (int)($_GET['days'] ?? 30);
            $where = "s.expiry_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)";
            $params = [$days];

            $company_ids = get_accessible_company_ids($user);
            if ($company_ids !== null) {
                if (empty($company_ids)) {
                    success_response([]);
                    return;
                }
                $placeholders = implode(',', array_fill(0, count($company_ids), '?'));
                $where .= " AND s.company_id IN ($placeholders)";
                $params = array_merge($params, $company_ids);
            }

            $stmt = $db->prepare(
                "SELECT s.*, c.name as company_name
                 FROM services s
                 JOIN companies c ON s.company_id = c.id
                 WHERE $where
                 ORDER BY s.expiry_date ASC"
            );
            $stmt->execute($params);
            success_response($stmt->fetchAll());
            break;

        case 'activity':
            authorize_minimum_role($user, ROLE_ADMIN);
            $limit = min(100, (int)($_GET['limit'] ?? 50));
            $stmt = $db->prepare(
                'SELECT al.*, u.name as user_name
                 FROM activity_logs al
                 LEFT JOIN users u ON al.user_id = u.id
                 ORDER BY al.created_at DESC
                 LIMIT ?'
            );
            $stmt->execute([$limit]);
            success_response($stmt->fetchAll());
            break;

        default:
            error_response('Invalid report type', 422);
    }
}
