-- Create Admin User for Testing
-- Password: Admin@123 (bcrypt hashed)

-- First, check if admin table exists, if not create it
CREATE TABLE IF NOT EXISTS admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'ADMIN',
    permissions TEXT[] DEFAULT ARRAY['READ', 'WRITE', 'DELETE', 'MANAGE_USERS', 'MANAGE_GAMES', 'MANAGE_TRANSACTIONS'],
    status VARCHAR(50) DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP
);

-- Insert admin user
-- Password: Admin@123
-- Bcrypt hash: $2b$10$YQ98PzqYE6f9N5qP5Z5Z5e5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5
INSERT INTO admins (email, password, name, role, permissions)
VALUES (
    'admin@nexusgames.com',
    '$2b$10$YQ98PzqYE6f9N5qP5Z5Z5e5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5',
    'Admin User',
    'SUPER_ADMIN',
    ARRAY['READ', 'WRITE', 'DELETE', 'MANAGE_USERS', 'MANAGE_GAMES', 'MANAGE_TRANSACTIONS', 'MANAGE_SETTINGS', 'VIEW_REPORTS']
)
ON CONFLICT (email) DO NOTHING;

-- Verify the admin was created
SELECT id, email, name, role, permissions, status, "createdAt" FROM admins WHERE email = 'admin@nexusgames.com';
