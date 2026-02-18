<?php
// API Response helpers

function json_response($data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json');
    echo json_encode($data);
    exit;
}

function success_response($data = null, string $message = 'Success', int $status = 200): void {
    json_response([
        'success' => true,
        'message' => $message,
        'data' => $data,
    ], $status);
}

function error_response(string $message, int $status = 400, $errors = null): void {
    $response = [
        'success' => false,
        'message' => $message,
    ];
    if ($errors !== null) {
        $response['errors'] = $errors;
    }
    json_response($response, $status);
}

function paginated_response(array $data, int $total, int $page, int $per_page): void {
    json_response([
        'success' => true,
        'data' => $data,
        'pagination' => [
            'total' => $total,
            'page' => $page,
            'per_page' => $per_page,
            'total_pages' => ceil($total / $per_page),
        ],
    ]);
}
