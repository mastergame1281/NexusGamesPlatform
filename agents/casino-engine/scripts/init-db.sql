-- Casino Engine Database Schema

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- For fuzzy search

-- Game Providers
CREATE TABLE providers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL UNIQUE,
    code VARCHAR(50) NOT NULL UNIQUE,
    status VARCHAR(20) DEFAULT 'active', -- active, inactive, maintenance
    integration_type VARCHAR(20) NOT NULL, -- seamless, transfer
    api_endpoint VARCHAR(500),
    api_key VARCHAR(255),
    config JSONB DEFAULT '{}',
    health_status VARCHAR(20) DEFAULT 'healthy', -- healthy, degraded, down
    last_health_check TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Game Categories
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) NOT NULL UNIQUE,
    parent_id UUID REFERENCES categories(id),
    icon VARCHAR(255),
    sort_order INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Games
CREATE TABLE games (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider_id UUID REFERENCES providers(id) ON DELETE CASCADE,
    external_id VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    description TEXT,
    type VARCHAR(50) NOT NULL, -- slot, table, live, crash, etc.
    volatility VARCHAR(20), -- low, medium, high
    rtp DECIMAL(5,2), -- 96.50
    max_win INT,
    min_bet DECIMAL(10,2),
    max_bet DECIMAL(10,2),
    lines INT,
    reels INT,
    features JSONB DEFAULT '[]', -- ["free_spins", "multipliers", "bonus_game"]
    theme JSONB DEFAULT '[]', -- ["adventure", "egypt", "fruit"]
    status VARCHAR(20) DEFAULT 'active', -- active, inactive, coming_soon
    is_mobile BOOLEAN DEFAULT true,
    is_demo BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,
    is_new BOOLEAN DEFAULT false,
    launch_date DATE,
    popularity_score INT DEFAULT 0,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(provider_id, external_id)
);

-- Game Categories (Many-to-Many)
CREATE TABLE game_categories (
    game_id UUID REFERENCES games(id) ON DELETE CASCADE,
    category_id UUID REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (game_id, category_id)
);

-- Game Assets
CREATE TABLE game_assets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    game_id UUID REFERENCES games(id) ON DELETE CASCADE,
    asset_type VARCHAR(50) NOT NULL, -- thumbnail, logo, background, video
    url VARCHAR(500) NOT NULL,
    cdn_url VARCHAR(500),
    width INT,
    height INT,
    size_bytes INT,
    mime_type VARCHAR(100),
    language VARCHAR(10) DEFAULT 'en',
    is_primary BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Game Translations
CREATE TABLE game_translations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    game_id UUID REFERENCES games(id) ON DELETE CASCADE,
    language VARCHAR(10) NOT NULL,
    name VARCHAR(255),
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(game_id, language)
);

-- Geo-blocking Rules
CREATE TABLE geo_blocks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    game_id UUID REFERENCES games(id) ON DELETE CASCADE,
    country_code VARCHAR(2) NOT NULL,
    is_blocked BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(game_id, country_code)
);

-- Game Sessions
CREATE TABLE game_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    player_id UUID NOT NULL, -- From gammatrix-core
    operator_id UUID NOT NULL,
    game_id UUID REFERENCES games(id),
    provider_id UUID REFERENCES providers(id),
    session_token VARCHAR(255) UNIQUE NOT NULL,
    launch_url TEXT,
    currency VARCHAR(3) NOT NULL,
    is_demo BOOLEAN DEFAULT false,
    ip_address VARCHAR(45),
    user_agent TEXT,
    country_code VARCHAR(2),
    device_type VARCHAR(20), -- desktop, mobile, tablet
    started_at TIMESTAMP DEFAULT NOW(),
    ended_at TIMESTAMP,
    last_activity TIMESTAMP DEFAULT NOW(),
    status VARCHAR(20) DEFAULT 'active' -- active, completed, expired
);

-- Lobby Configurations
CREATE TABLE lobbies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    operator_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL,
    config JSONB NOT NULL DEFAULT '{}', -- Layout, sections, filters
    is_default BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(operator_id, slug)
);

-- Lobby Sections
CREATE TABLE lobby_sections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    lobby_id UUID REFERENCES lobbies(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL, -- featured, category, provider, jackpot, new
    config JSONB DEFAULT '{}', -- Filters, sort, limit
    sort_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW()
);

-- A/B Test Configurations
CREATE TABLE ab_tests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    lobby_id UUID REFERENCES lobbies(id),
    variant_a JSONB NOT NULL,
    variant_b JSONB NOT NULL,
    traffic_split INT DEFAULT 50, -- Percentage for variant_b
    start_date TIMESTAMP,
    end_date TIMESTAMP,
    status VARCHAR(20) DEFAULT 'draft', -- draft, running, completed
    created_at TIMESTAMP DEFAULT NOW()
);

-- Free Rounds Campaigns
CREATE TABLE free_rounds_campaigns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    operator_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    game_id UUID REFERENCES games(id),
    rounds_count INT NOT NULL,
    bet_level DECIMAL(10,2),
    wagering_requirement DECIMAL(5,2) DEFAULT 0, -- 35x
    expiry_days INT DEFAULT 7,
    max_win DECIMAL(10,2),
    start_date TIMESTAMP NOT NULL,
    end_date TIMESTAMP,
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT NOW()
);

-- Free Rounds Allocations
CREATE TABLE free_rounds_allocations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    campaign_id UUID REFERENCES free_rounds_campaigns(id) ON DELETE CASCADE,
    player_id UUID NOT NULL,
    rounds_total INT NOT NULL,
    rounds_used INT DEFAULT 0,
    rounds_remaining INT,
    wagering_required DECIMAL(10,2) DEFAULT 0,
    wagering_completed DECIMAL(10,2) DEFAULT 0,
    total_win DECIMAL(10,2) DEFAULT 0,
    allocated_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP NOT NULL,
    completed_at TIMESTAMP,
    status VARCHAR(20) DEFAULT 'active' -- active, completed, expired, cancelled
);

-- Jackpots
CREATE TABLE jackpots (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    game_id UUID REFERENCES games(id),
    provider_id UUID REFERENCES providers(id),
    name VARCHAR(255) NOT NULL,
    type VARCHAR(20) NOT NULL, -- fixed, progressive, pooled
    amount DECIMAL(15,2) NOT NULL DEFAULT 0,
    currency VARCHAR(3) NOT NULL,
    seed_amount DECIMAL(15,2),
    contribution_rate DECIMAL(5,2), -- Percentage per bet
    last_won_at TIMESTAMP,
    last_won_amount DECIMAL(15,2),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Game Analytics
CREATE TABLE game_analytics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    game_id UUID REFERENCES games(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    plays_count INT DEFAULT 0,
    unique_players INT DEFAULT 0,
    total_bet DECIMAL(15,2) DEFAULT 0,
    total_win DECIMAL(15,2) DEFAULT 0,
    avg_session_duration INT, -- seconds
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(game_id, date)
);

-- Indexes for performance
CREATE INDEX idx_games_provider ON games(provider_id);
CREATE INDEX idx_games_type ON games(type);
CREATE INDEX idx_games_status ON games(status);
CREATE INDEX idx_games_popularity ON games(popularity_score DESC);
CREATE INDEX idx_games_name_trgm ON games USING gin(name gin_trgm_ops);
CREATE INDEX idx_games_slug ON games(slug);

CREATE INDEX idx_sessions_player ON game_sessions(player_id);
CREATE INDEX idx_sessions_status ON game_sessions(status);
CREATE INDEX idx_sessions_started ON game_sessions(started_at DESC);

CREATE INDEX idx_free_rounds_player ON free_rounds_allocations(player_id);
CREATE INDEX idx_free_rounds_status ON free_rounds_allocations(status);
CREATE INDEX idx_free_rounds_expires ON free_rounds_allocations(expires_at);

CREATE INDEX idx_assets_game ON game_assets(game_id);
CREATE INDEX idx_geo_blocks_game ON geo_blocks(game_id);

-- Seed default categories
INSERT INTO categories (name, slug, icon, sort_order) VALUES
('Slots', 'slots', '🎰', 1),
('Table Games', 'table-games', '🎲', 2),
('Live Casino', 'live-casino', '🎥', 3),
('Jackpots', 'jackpots', '💰', 4),
('New Games', 'new-games', '🆕', 5),
('Popular', 'popular', '🔥', 6);

-- Seed sample providers
INSERT INTO providers (name, code, integration_type, status) VALUES
('Pragmatic Play', 'PRAGMATIC', 'seamless', 'active'),
('Evolution Gaming', 'EVOLUTION', 'seamless', 'active'),
('NetEnt', 'NETENT', 'seamless', 'active'),
('Play''n GO', 'PLAYNGO', 'seamless', 'active'),
('Push Gaming', 'PUSH', 'seamless', 'active'),
('Hacksaw Gaming', 'HACKSAW', 'seamless', 'active');
