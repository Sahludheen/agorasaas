# AgoraSaaS - Deployment Guide for Hostinger Shared Hosting

## Architecture
- **Frontend**: Next.js (static export) → HTML/CSS/JS files
- **Backend**: PHP REST API with JWT authentication
- **Database**: MySQL

## Prerequisites
- Hostinger shared hosting with PHP 7.4+ and MySQL
- Node.js installed locally (for building the frontend)

## Step 1: Create MySQL Database

1. Login to Hostinger hPanel → **Databases** → **MySQL Databases**
2. Create a new database (e.g., `agorasaas`)
3. Note your database name, username, and password
4. Import the schema: Go to **phpMyAdmin** and import `api/migrations/001_create_tables.sql`

## Step 2: Build Frontend

```bash
cd frontend
npm install
npm run build
```

This creates the `frontend/out/` folder with static HTML files.

## Step 3: Configure API

1. Copy `api/config/env.example.php` to `api/config/env.php`
2. Update with your Hostinger database credentials:

```php
putenv('DB_HOST=localhost');
putenv('DB_NAME=u123456789_agorasaas');
putenv('DB_USER=u123456789_admin');
putenv('DB_PASS=your_secure_password');
putenv('JWT_SECRET=generate-a-random-32-char-string');
putenv('ALLOWED_ORIGINS=https://yourdomain.com');
```

## Step 4: Upload to Hostinger

Upload to `public_html/` with this structure:

```
public_html/
├── .htaccess           (from public/.htaccess)
├── index.html          (from frontend/out/index.html)
├── _next/              (from frontend/out/_next/)
├── login/              (from frontend/out/login/)
├── dashboard/          (from frontend/out/dashboard/)
├── users/              (from frontend/out/users/)
├── companies/          (from frontend/out/companies/)
├── services/           (from frontend/out/services/)
├── assignments/        (from frontend/out/assignments/)
└── api/
    ├── .htaccess
    ├── index.php
    ├── config/
    │   ├── constants.php
    │   ├── database.php
    │   └── env.php       (created from env.example.php)
    ├── controllers/
    ├── helpers/
    └── middleware/
```

## Step 5: First Login

- **Email**: admin@agorasaas.com
- **Password**: admin123
- **IMPORTANT**: Change the password immediately after first login!

## Default User Hierarchy

| Level | Role | Description |
|-------|------|-------------|
| 1 | Super Admin | Full system control |
| 2 | Admin | Internal management |
| 3 | Our Staff | Operations team |
| 4 | Client Admin | Client company manager |
| 5 | Client Staff | End user |

## Service Types Managed
- Antivirus Subscriptions
- Microsoft Email Subscriptions
- Hostinger Email Hosting
- Web Hosting Services
- IT AMC Contracts
- Office 365 Subscriptions
- Website AMC
- Vehicle Insurance
- Vehicle Registration

## API Endpoints

### Authentication
- `POST /api/auth/login` - Login
- `POST /api/auth/refresh` - Refresh token
- `POST /api/auth/logout` - Logout
- `GET /api/auth/me` - Current user
- `PUT /api/auth/profile` - Update profile

### Users
- `GET /api/users` - List users
- `POST /api/users` - Create user
- `PUT /api/users/:id` - Update user
- `DELETE /api/users/:id` - Delete user

### Companies
- `GET /api/companies` - List companies
- `POST /api/companies` - Create company
- `PUT /api/companies/:id` - Update company
- `DELETE /api/companies/:id` - Delete company

### Services
- `GET /api/services` - List services
- `POST /api/services` - Create service
- `PUT /api/services/:id` - Update service
- `DELETE /api/services/:id` - Delete service

### Other
- `GET /api/categories` - List categories
- `POST /api/categories` - Create category
- `GET/POST/DELETE /api/assignments` - Staff-client assignments
- `GET /api/dashboard` - Dashboard data
- `GET /api/reports` - Reports
