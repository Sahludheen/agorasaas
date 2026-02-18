<?php
// Main API Router
// All requests go through this file via .htaccess rewrite

// Load environment (create env.php from env.example.php)
if (file_exists(__DIR__ . '/config/env.php')) {
    require_once __DIR__ . '/config/env.php';
}

// Load config & helpers
require_once __DIR__ . '/config/constants.php';
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/helpers/jwt.php';
require_once __DIR__ . '/helpers/response.php';
require_once __DIR__ . '/helpers/validation.php';

// Load middleware
require_once __DIR__ . '/middleware/cors.php';
require_once __DIR__ . '/middleware/auth.php';

// Load controllers
require_once __DIR__ . '/controllers/auth.php';
require_once __DIR__ . '/controllers/users.php';
require_once __DIR__ . '/controllers/companies.php';
require_once __DIR__ . '/controllers/services.php';
require_once __DIR__ . '/controllers/assignments.php';
require_once __DIR__ . '/controllers/dashboard.php';

// Handle CORS
handle_cors();

// Parse request
$method = $_SERVER['REQUEST_METHOD'];
$uri = $_SERVER['REQUEST_URI'];

// Remove query string and base path
$uri = parse_url($uri, PHP_URL_PATH);
$uri = preg_replace('#^/api#', '', $uri); // Remove /api prefix
$uri = rtrim($uri, '/');

// Route the request
try {
    switch (true) {
        // Auth routes
        case $uri === '/auth/login' && $method === 'POST':
            handle_login();
            break;
        case $uri === '/auth/refresh' && $method === 'POST':
            handle_refresh_token();
            break;
        case $uri === '/auth/logout' && $method === 'POST':
            handle_logout();
            break;
        case $uri === '/auth/me' && $method === 'GET':
            handle_me();
            break;
        case $uri === '/auth/profile' && $method === 'PUT':
            handle_update_profile();
            break;

        // User routes
        case $uri === '/users' && $method === 'GET':
            handle_list_users();
            break;
        case preg_match('#^/users/(\d+)$#', $uri, $m) && $method === 'GET':
            $_GET['id'] = $m[1];
            handle_get_user();
            break;
        case $uri === '/users' && $method === 'POST':
            handle_create_user();
            break;
        case preg_match('#^/users/(\d+)$#', $uri, $m) && $method === 'PUT':
            $_GET['id'] = $m[1];
            handle_update_user();
            break;
        case preg_match('#^/users/(\d+)$#', $uri, $m) && $method === 'DELETE':
            $_GET['id'] = $m[1];
            handle_delete_user();
            break;

        // Company routes
        case $uri === '/companies' && $method === 'GET':
            handle_list_companies();
            break;
        case preg_match('#^/companies/(\d+)$#', $uri, $m) && $method === 'GET':
            $_GET['id'] = $m[1];
            handle_get_company();
            break;
        case $uri === '/companies' && $method === 'POST':
            handle_create_company();
            break;
        case preg_match('#^/companies/(\d+)$#', $uri, $m) && $method === 'PUT':
            $_GET['id'] = $m[1];
            handle_update_company();
            break;
        case preg_match('#^/companies/(\d+)$#', $uri, $m) && $method === 'DELETE':
            $_GET['id'] = $m[1];
            handle_delete_company();
            break;

        // Service routes
        case $uri === '/services' && $method === 'GET':
            handle_list_services();
            break;
        case preg_match('#^/services/(\d+)$#', $uri, $m) && $method === 'GET':
            $_GET['id'] = $m[1];
            handle_get_service();
            break;
        case $uri === '/services' && $method === 'POST':
            handle_create_service();
            break;
        case preg_match('#^/services/(\d+)$#', $uri, $m) && $method === 'PUT':
            $_GET['id'] = $m[1];
            handle_update_service();
            break;
        case preg_match('#^/services/(\d+)$#', $uri, $m) && $method === 'DELETE':
            $_GET['id'] = $m[1];
            handle_delete_service();
            break;

        // Service categories
        case $uri === '/categories' && $method === 'GET':
            handle_list_categories();
            break;
        case $uri === '/categories' && $method === 'POST':
            handle_create_category();
            break;

        // Staff-Client assignments
        case $uri === '/assignments' && $method === 'GET':
            handle_list_assignments();
            break;
        case $uri === '/assignments' && $method === 'POST':
            handle_create_assignment();
            break;
        case preg_match('#^/assignments/(\d+)$#', $uri, $m) && $method === 'DELETE':
            $_GET['id'] = $m[1];
            handle_delete_assignment();
            break;

        // Dashboard & Reports
        case $uri === '/dashboard' && $method === 'GET':
            handle_dashboard();
            break;
        case $uri === '/reports' && $method === 'GET':
            handle_reports();
            break;

        default:
            error_response('Route not found', 404);
    }
} catch (PDOException $e) {
    error_response('Database error', 500);
} catch (Exception $e) {
    error_response('Internal server error', 500);
}
