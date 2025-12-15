-- Migration: Add multi-currency support for sports-bet-365 tenant
-- Date: 2025-12-15
-- Description: Updates the sports-bet-365 tenant to support all requested currencies
-- Database: white_label (PostgreSQL)
-- Status: APPLIED

-- Update the currencies configuration for sports-bet-365 tenant
UPDATE tenant_configs
SET currencies = jsonb_set(
    currencies,
    '{supported}',
    '["AED", "AFN", "ALL", "AMD", "AOA", "ARS", "AUD", "AZN", "BAM", "BCH", "BDT", "BDT2", "BGN", "BHD", "BIT", "BND", "BOB", "BRL", "BTC", "BWP", "BYN", "BZD", "CAD", "CDF", "CDF2", "CHF", "CLP", "CNY", "CNY2", "COP", "COP2", "CRC", "CUP", "CZK", "DKK", "DOP", "DZD", "EGP", "ETB", "ETH", "EUR", "FRF", "GBP", "GEL", "GHS", "GNF", "GTQ", "GYD", "HKD", "HKD2", "HNL", "HRK", "HTG", "HUF", "IDR", "IDR2", "ILS", "INR", "INR2", "IQD", "IRR", "IRR2", "ISK", "JMD", "JOD", "JPY", "JPY2", "KES", "KGS", "KHR", "KHR2", "KRW", "KRW2", "KSH", "KWD", "KZT", "LAK", "LAK2", "LBP", "LBP2", "LKR", "LSL", "LYD", "MAD", "MBT", "MDL", "MGA", "MKD", "MMK", "MMK2", "MMK3", "MNT", "MRU", "MVR", "MWK", "MXN", "MYR", "MYR2", "MZN", "NAD", "NGN", "NOK", "NPR", "NTD", "NZD", "OMR", "OTH", "PAB", "PEN", "PGK", "PHP", "PHP2", "PKR", "PKR2", "PLN", "PYG", "PYG2", "QAR", "RON", "RSD", "RUB", "RWF", "SAR", "SCR", "SDG", "SEK", "SGD", "SOS", "SYP", "SZL", "THB", "THB2", "TJS", "TMT", "TND", "TOP", "TRY", "TWD", "TZS", "UAH", "UGX", "USD", "USDT", "UYU", "UZS", "UZS2", "VES", "VND", "VND2", "XAF", "XOF", "ZAR", "ZMW", "ZWL"]'::jsonb
),
updated_at = NOW()
WHERE tenant_id IN (
    SELECT id FROM tenants WHERE slug = 'sports-bet-365'
);

-- Also enable multiCurrency feature flag for the tenant
UPDATE tenant_configs
SET feature_flags = jsonb_set(
    feature_flags,
    '{multiCurrency}',
    'true'::jsonb
),
updated_at = NOW()
WHERE tenant_id IN (
    SELECT id FROM tenants WHERE slug = 'sports-bet-365'
);

-- Verify the update
-- SELECT t.slug, tc.currencies->>'default' as default_currency,
--        jsonb_array_length(tc.currencies->'supported') as currency_count
-- FROM tenant_configs tc
-- JOIN tenants t ON tc.tenant_id = t.id
-- WHERE t.slug = 'sports-bet-365';

-- Rollback script (run if needed to undo)
-- UPDATE tenant_configs
-- SET currencies = jsonb_set(currencies, '{supported}', '["USD"]'::jsonb),
--     feature_flags = jsonb_set(feature_flags, '{multiCurrency}', 'false'::jsonb),
--     updated_at = NOW()
-- WHERE tenant_id IN (SELECT id FROM tenants WHERE slug = 'sports-bet-365');
