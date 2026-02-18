<?php
// JWT Configuration
define('JWT_SECRET', getenv('JWT_SECRET') ?: 'change-this-to-a-secure-random-string');
define('JWT_EXPIRY', 86400); // 24 hours
define('JWT_REFRESH_EXPIRY', 604800); // 7 days

// User Roles
define('ROLE_SUPER_ADMIN', 'super_admin');
define('ROLE_ADMIN', 'admin');
define('ROLE_OUR_STAFF', 'our_staff');
define('ROLE_CLIENT_ADMIN', 'client_admin');
define('ROLE_CLIENT_STAFF', 'client_staff');

// Role hierarchy (higher number = higher privilege)
define('ROLE_HIERARCHY', [
    ROLE_CLIENT_STAFF => 1,
    ROLE_CLIENT_ADMIN => 2,
    ROLE_OUR_STAFF => 3,
    ROLE_ADMIN => 4,
    ROLE_SUPER_ADMIN => 5,
]);

// All valid roles
define('ALL_ROLES', [
    ROLE_SUPER_ADMIN,
    ROLE_ADMIN,
    ROLE_OUR_STAFF,
    ROLE_CLIENT_ADMIN,
    ROLE_CLIENT_STAFF,
]);

// Internal roles (AGORA staff)
define('INTERNAL_ROLES', [
    ROLE_SUPER_ADMIN,
    ROLE_ADMIN,
    ROLE_OUR_STAFF,
]);

// Client roles
define('CLIENT_ROLES', [
    ROLE_CLIENT_ADMIN,
    ROLE_CLIENT_STAFF,
]);

// Account statuses
define('STATUS_ACTIVE', 'active');
define('STATUS_SUSPENDED', 'suspended');
define('STATUS_INACTIVE', 'inactive');

// CORS
define('ALLOWED_ORIGINS', getenv('ALLOWED_ORIGINS') ?: '*');
