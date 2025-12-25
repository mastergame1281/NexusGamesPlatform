import json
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

# Group routes by service
service_routes = {}
for route in routes_data['data']:
    service_id = route['service']['id']
    service_name = service_map.get(service_id, 'UNKNOWN')
    
    if service_name not in service_routes:
        service_routes[service_name] = []
    
    service_routes[service_name].append({
        'name': route['name'],
        'paths': route.get('paths', []),
        'methods': route.get('methods', ['ALL'])
    })

# Print grouped routes
print("=" * 100)
print("COMPLETE KONG GATEWAY ROUTE CONFIGURATION")
print("=" * 100)
print()

# Order services logically
service_order = [
    'auth-service',
    'gammatrix-core', 
    'game-catalog',
    'aggregator-integration',
    'partner-matrix',
    'bonus-engine',
    'white-label-engine',
    'money-matrix',
    'compliance-engine',
    'notification-gateway'
]

total_routes = 0

for service_name in service_order:
    if service_name in service_routes:
        routes = sorted(service_routes[service_name], key=lambda x: x['name'])
        print(f"SERVICE: {service_name.upper()}")
        print("-" * 100)
        
        for route in routes:
            methods_str = ','.join(route['methods'][:3]) if len(route['methods']) <= 3 else ','.join(route['methods'][:2]) + ',+'
            paths_str = ', '.join(route['paths'])
            print(f"  {route['name']:40} | {methods_str:15} | {paths_str}")
            total_routes += 1
        print()

print("=" * 100)
print(f"TOTAL ROUTES CONFIGURED: {total_routes}")
print("=" * 100)

# Count routes per service
print()
print("ROUTES PER SERVICE:")
for service_name in service_order:
    if service_name in service_routes:
        count = len(service_routes[service_name])
        print(f"  {service_name:30} : {count:2} routes")
