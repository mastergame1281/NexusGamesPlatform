-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create providers table
CREATE TABLE IF NOT EXISTS providers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  code VARCHAR(255) UNIQUE NOT NULL,
  status VARCHAR(50) DEFAULT 'active',
  integration_type VARCHAR(255) NOT NULL,
  api_endpoint VARCHAR(255),
  api_key VARCHAR(255),
  config JSONB DEFAULT '{}',
  health_status VARCHAR(50) DEFAULT 'healthy',
  last_health_check TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Create categories table
CREATE TABLE IF NOT EXISTS categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  parent_id UUID,
  icon VARCHAR(255),
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  FOREIGN KEY (parent_id) REFERENCES categories(id)
);

-- Create games table
CREATE TABLE IF NOT EXISTS games (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider_id UUID NOT NULL,
  external_id VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  description TEXT,
  type VARCHAR(100) NOT NULL,
  volatility VARCHAR(50),
  rtp DECIMAL(5,2),
  max_win INTEGER,
  min_bet DECIMAL(10,2),
  max_bet DECIMAL(10,2),
  lines INTEGER,
  reels INTEGER,
  features JSONB DEFAULT '[]',
  theme JSONB DEFAULT '[]',
  status VARCHAR(50) DEFAULT 'active',
  is_mobile BOOLEAN DEFAULT true,
  is_demo BOOLEAN DEFAULT true,
  is_featured BOOLEAN DEFAULT false,
  is_new BOOLEAN DEFAULT false,
  launch_date DATE,
  popularity_score INTEGER DEFAULT 0,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  FOREIGN KEY (provider_id) REFERENCES providers(id)
);

-- Create game_categories junction table
CREATE TABLE IF NOT EXISTS game_categories (
  game_id UUID NOT NULL,
  category_id UUID NOT NULL,
  PRIMARY KEY (game_id, category_id),
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_games_provider_id ON games(provider_id);
CREATE INDEX IF NOT EXISTS idx_games_status ON games(status);
CREATE INDEX IF NOT EXISTS idx_games_is_featured ON games(is_featured);
CREATE INDEX IF NOT EXISTS idx_games_is_new ON games(is_new);
CREATE INDEX IF NOT EXISTS idx_games_popularity_score ON games(popularity_score DESC);
CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON categories(parent_id);
