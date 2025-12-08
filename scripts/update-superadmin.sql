-- Update superadmin password hash
UPDATE users
SET "passwordHash" = '$2b$10$GGPYuO6O7Kz3Kt3MDJPile.eJnvWkwg.OprqdpbmI5nibkJHJew2C'
WHERE email = 'superadmin@nexusgames.com';
