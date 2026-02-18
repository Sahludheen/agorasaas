<?php
// Copy this file to env.php and update with your values
// NEVER commit env.php to version control

putenv('DB_HOST=localhost');
putenv('DB_NAME=agorasaas');
putenv('DB_USER=your_db_user');
putenv('DB_PASS=your_db_password');
putenv('JWT_SECRET=your-secure-random-string-min-32-chars');
putenv('ALLOWED_ORIGINS=https://yourdomain.com');
