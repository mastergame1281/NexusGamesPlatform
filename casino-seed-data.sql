-- Insert test providers
INSERT INTO providers (name, code, integration_type, api_endpoint, status) VALUES
  ('Pragmatic Play', 'pragmatic', 'api', 'https://api.pragmaticplay.net', 'active'),
  ('Evolution Gaming', 'evolution', 'api', 'https://api.evolutiongaming.com', 'active'),
  ('NetEnt', 'netent', 'api', 'https://api.netent.com', 'active'),
  ('Play''n GO', 'playngo', 'api', 'https://api.playngo.com', 'active'),
  ('Microgaming', 'microgaming', 'api', 'https://api.microgaming.com', 'active')
ON CONFLICT (code) DO NOTHING;

-- Insert test categories
INSERT INTO categories (name, slug, sort_order) VALUES
  ('Slots', 'slots', 1),
  ('Table Games', 'table-games', 2),
  ('Live Casino', 'live-casino', 3),
  ('Jackpots', 'jackpots', 4),
  ('New Games', 'new-games', 5),
  ('Popular', 'popular', 6)
ON CONFLICT (slug) DO NOTHING;

-- Get provider and category IDs for reference
DO $$
DECLARE
  pragmatic_id UUID;
  evolution_id UUID;
  netent_id UUID;
  playngo_id UUID;
  microgaming_id UUID;
  slots_id UUID;
  table_id UUID;
  live_id UUID;
  jackpot_id UUID;
  new_id UUID;
  popular_id UUID;
BEGIN
  SELECT id INTO pragmatic_id FROM providers WHERE code = 'pragmatic';
  SELECT id INTO evolution_id FROM providers WHERE code = 'evolution';
  SELECT id INTO netent_id FROM providers WHERE code = 'netent';
  SELECT id INTO playngo_id FROM providers WHERE code = 'playngo';
  SELECT id INTO microgaming_id FROM providers WHERE code = 'microgaming';

  SELECT id INTO slots_id FROM categories WHERE slug = 'slots';
  SELECT id INTO table_id FROM categories WHERE slug = 'table-games';
  SELECT id INTO live_id FROM categories WHERE slug = 'live-casino';
  SELECT id INTO jackpot_id FROM categories WHERE slug = 'jackpots';
  SELECT id INTO new_id FROM categories WHERE slug = 'new-games';
  SELECT id INTO popular_id FROM categories WHERE slug = 'popular';

  -- Insert test games
  INSERT INTO games (provider_id, external_id, name, slug, description, type, volatility, rtp, is_featured, is_new, popularity_score) VALUES
    (pragmatic_id, 'pp_gates_olympus', 'Gates of Olympus', 'gates-of-olympus', 'Enter the realm of the gods', 'slot', 'high', 96.50, true, false, 95),
    (pragmatic_id, 'pp_sweet_bonanza', 'Sweet Bonanza', 'sweet-bonanza', 'Sweet treats and big wins', 'slot', 'medium', 96.51, true, true, 92),
    (pragmatic_id, 'pp_wolf_gold', 'Wolf Gold', 'wolf-gold', 'Howl at the moon for massive wins', 'slot', 'medium', 96.00, false, false, 88),
    (netent_id, 'ne_starburst', 'Starburst', 'starburst', 'Classic space-themed slot', 'slot', 'low', 96.09, true, false, 90),
    (netent_id, 'ne_gonzo_quest', 'Gonzo''s Quest', 'gonzos-quest', 'Join Gonzo on his adventure', 'slot', 'medium', 95.97, false, false, 85),
    (playngo_id, 'pg_book_dead', 'Book of Dead', 'book-of-dead', 'Ancient Egyptian treasures await', 'slot', 'high', 94.25, true, false, 87),
    (playngo_id, 'pg_reactoonz', 'Reactoonz', 'reactoonz', 'Cute aliens, big wins', 'slot', 'high', 96.51, false, true, 83),
    (evolution_id, 'evo_lightning_roulette', 'Lightning Roulette', 'lightning-roulette', 'Electrifying live roulette', 'live-casino', null, 97.30, true, false, 94),
    (evolution_id, 'evo_crazy_time', 'Crazy Time', 'crazy-time', 'The ultimate game show', 'live-casino', null, 95.41, true, true, 96),
    (evolution_id, 'evo_blackjack', 'Blackjack', 'live-blackjack', 'Classic live blackjack', 'live-casino', null, 99.28, false, false, 89),
    (microgaming_id, 'mg_mega_moolah', 'Mega Moolah', 'mega-moolah', 'Life-changing progressive jackpot', 'slot', 'medium', 88.12, true, false, 91),
    (microgaming_id, 'mg_immortal_romance', 'Immortal Romance', 'immortal-romance', 'Vampire romance and riches', 'slot', 'medium', 96.86, false, false, 84)
  ON CONFLICT (slug) DO NOTHING;

  -- Link games to categories
  INSERT INTO game_categories (game_id, category_id)
  SELECT g.id, slots_id FROM games g WHERE g.type = 'slot' AND NOT EXISTS (SELECT 1 FROM game_categories gc WHERE gc.game_id = g.id AND gc.category_id = slots_id);

  INSERT INTO game_categories (game_id, category_id)
  SELECT g.id, live_id FROM games g WHERE g.type = 'live-casino' AND NOT EXISTS (SELECT 1 FROM game_categories gc WHERE gc.game_id = g.id AND gc.category_id = live_id);

  INSERT INTO game_categories (game_id, category_id)
  SELECT g.id, new_id FROM games g WHERE g.is_new = true AND NOT EXISTS (SELECT 1 FROM game_categories gc WHERE gc.game_id = g.id AND gc.category_id = new_id);

  INSERT INTO game_categories (game_id, category_id)
  SELECT g.id, popular_id FROM games g WHERE g.is_featured = true AND NOT EXISTS (SELECT 1 FROM game_categories gc WHERE gc.game_id = g.id AND gc.category_id = popular_id);

  INSERT INTO game_categories (game_id, category_id)
  SELECT g.id, jackpot_id FROM games g WHERE g.slug = 'mega-moolah' AND NOT EXISTS (SELECT 1 FROM game_categories gc WHERE gc.game_id = g.id AND gc.category_id = jackpot_id);

END $$;
