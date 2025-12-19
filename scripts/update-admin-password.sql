UPDATE users
SET "passwordHash" = '$2b$10$LQF1qof.czVbsKrHyWFyeOpIAhQx2aTpz/FTlSAl/RJOIyeYRulx2'
WHERE email = 'superadmin@nexusgames.com'
RETURNING id, email, "passwordHash";
