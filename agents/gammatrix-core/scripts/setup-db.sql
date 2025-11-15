-- Create database
CREATE DATABASE gammatrix;

-- Connect to database
\c gammatrix

-- Create extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- Verify
SELECT version();
