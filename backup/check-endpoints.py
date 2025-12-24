import json
import re
import sys

# Force UTF-8 encoding
if sys.platform == 'win32':
    import codecs
    sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer, 'strict')

# Load Kong data
with open('kong-routes-full.json', encoding='utf-8') as f:
    routes_data = json.load(f)
with open('kong-services-full.json', encoding='utf-8') as f:
    services_data = json.load(f)

# Create service ID to name mapping
service_map = {}
for svc in services_data['data']:
    service_map[svc['id']] = svc['name']

# Create route to service mapping
route_mappings = []
for route in routes_data['data']:
    route_name = route['name']
    paths = route.get('paths', [])
    service_id = route['service']['id']
    service_name = service_map.get(service_id, 'UNKNOWN')
    route_mappings.append({
        'route_name': route_name,
        'paths': paths,
        'service': service_name
    })

# Expected endpoints from documentation
expected_endpoints = [
    ('/auth', 'auth-service', 'Authentication - Login'),
    ('/api/v1/auth/admin/.*', 'auth-service', 'Authentication - Admin API'),
    ('/api/v1/admin/.*', 'gammatrix-core', 'Dashboard & Admin'),
    ('/api/v1/players(/.*)?', 'gammatrix-core', 'Players Management'),
    ('/api/v1/wallets/.*', 'gammatrix-core', 'Wallets'),
    ('/api/v1/transactions(/.*)?', 'gammatrix-core', 'Transactions'),
    ('/games(/.*)?', 'game-catalog', 'Games'),
    ('/providers(/.*)?', 'game-catalog', 'Providers'),
    ('/api/v1/withdrawals/.*', 'money-matrix', 'Withdrawals'),
    ('/partners(/.*)?', 'partner-matrix', 'Partners'),
    ('/commissions/.*', 'partner-matrix', 'Commissions'),
    ('/reports/.*', 'partner-matrix', 'Reports'),
    ('/bonus/.*', 'bonus-engine', 'Bonuses'),
    ('/campaigns(/.*)?', 'bonus-engine', 'Campaigns'),
    ('/whitelabel', 'white-label-engine', 'Tenants'),
    ('/gammatrix/api/v1/compliance/.*', 'compliance-engine', 'Compliance KYC'),
    ('/compliance/.*', 'compliance-engine', 'Compliance AML/RG'),
    ('/aggregator/.*', 'aggregator-integration', 'Aggregator/GSC'),
    ('/money/.*', 'money-matrix', 'Money/Payments'),
]

print("=" * 80)
print("ENDPOINT VERIFICATION REPORT")
print("=" * 80)
print()

# Check each expected endpoint
missing = []
wrong_service = []
correct = []

for expected_path, expected_service, description in expected_endpoints:
    found = False
    for mapping in route_mappings:
        for path in mapping['paths']:
            # Match the path pattern
            if path == expected_path:
                found = True
                if mapping['service'] == expected_service:
                    correct.append((description, expected_path, mapping['service'], mapping['route_name']))
                    print(f"[OK] {description:30} | {expected_path:35} -> {mapping['service']}")
                else:
                    wrong_service.append((description, expected_path, expected_service, mapping['service']))
                    print(f"[!!] {description:30} | {expected_path:35} -> {mapping['service']} (expected: {expected_service})")
                break
        if found:
            break
    
    if not found:
        missing.append((description, expected_path, expected_service))
        print(f"[XX] {description:30} | {expected_path:35} -> MISSING ROUTE")

print()
print("=" * 80)
print("SUMMARY")
print("=" * 80)
print(f"Correct:       {len(correct)}")
print(f"Wrong Service: {len(wrong_service)}")
print(f"Missing:       {len(missing)}")
print(f"Total Expected:  {len(expected_endpoints)}")

if wrong_service:
    print()
    print("WRONG SERVICE MAPPINGS:")
    for desc, path, expected, actual in wrong_service:
        print(f"  - {desc}: {path}")
        print(f"    Expected: {expected}, Got: {actual}")

if missing:
    print()
    print("MISSING ROUTES:")
    for desc, path, expected in missing:
        print(f"  - {desc}: {path} -> {expected}")
