#!/bin/bash

# Get fresh admin token
ADMIN_TOKEN=$(curl -s -X POST http://localhost:3011/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"superadmin@nexusgames.com","password":"Admin123!"}' | \
  grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)

echo "Admin token obtained"

TENANT_A="4f4817f1-51ff-44f7-89ce-1a89c6cd40b4"
TENANT_B="cacdb512-a72b-4df6-8111-ef533339c91c"

echo ""
echo "=== Configuring CasinoRoyale Branding (Gold/Luxury Theme) ==="
curl -s -X PUT "http://localhost:3010/api/v1/tenants/$TENANT_A/branding" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "brandName": "Casino Royale",
    "tagline": "Experience Royal Gaming",
    "colors": {
      "primary": "#D4AF37",
      "primaryHover": "#C9A227",
      "secondary": "#1A1A2E",
      "accent": "#E6BE8A",
      "background": "#0F0F1A",
      "surface": "#1A1A2E",
      "text": "#FFFFFF",
      "textSecondary": "#B8B8B8",
      "success": "#4CAF50",
      "warning": "#FF9800",
      "error": "#F44336",
      "info": "#2196F3",
      "border": "#3D3D5C"
    },
    "typography": {
      "fontFamily": "Playfair Display, Georgia, serif",
      "fontFamilyHeading": "Cinzel, Times New Roman, serif",
      "fontSize": {"base": "16px", "sm": "14px", "lg": "18px", "xl": "24px"},
      "fontWeight": {"normal": 400, "medium": 500, "bold": 700}
    },
    "seo": {
      "title": "Casino Royale - Premium Online Casino",
      "description": "Experience the finest online casino gaming at Casino Royale",
      "keywords": ["casino", "slots", "blackjack", "roulette", "live dealer"]
    }
  }'

echo ""
echo ""
echo "=== Configuring SportsBet365 Branding (Green/Sports Theme) ==="
curl -s -X PUT "http://localhost:3010/api/v1/tenants/$TENANT_B/branding" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "brandName": "SportsBet365",
    "tagline": "Bet on Champions",
    "colors": {
      "primary": "#00A651",
      "primaryHover": "#008C44",
      "secondary": "#1E3A5F",
      "accent": "#FFD700",
      "background": "#0D1B2A",
      "surface": "#1B2838",
      "text": "#FFFFFF",
      "textSecondary": "#A8B2BD",
      "success": "#00C853",
      "warning": "#FFB300",
      "error": "#FF5252",
      "info": "#448AFF",
      "border": "#2D4A6F"
    },
    "typography": {
      "fontFamily": "Roboto, Arial, sans-serif",
      "fontFamilyHeading": "Montserrat, Helvetica, sans-serif",
      "fontSize": {"base": "16px", "sm": "14px", "lg": "18px", "xl": "24px"},
      "fontWeight": {"normal": 400, "medium": 500, "bold": 700}
    },
    "seo": {
      "title": "SportsBet365 - Premier Sports Betting",
      "description": "The best odds on football, basketball, tennis and more",
      "keywords": ["sports betting", "football", "live betting", "odds", "sports"]
    }
  }'

echo ""
echo ""
echo "=== Branding configuration complete ==="
