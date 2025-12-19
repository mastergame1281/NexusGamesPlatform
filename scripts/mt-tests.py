#!/usr/bin/env python3
"""
Multi-Tenant Pre-Production Test Suite
Tests tenant isolation, authorization, and security
"""

import subprocess
import json
import sys
import time

# Test configuration
AUTH_SERVICE = "http://localhost:3100"
GAMMATRIX_CORE = "http://localhost:3200"
TIMESTAMP = str(int(time.time()))

# Test results
results = []

def run_curl(method, url, data=None, headers=None, service="auth"):
    """Run curl command and return response"""
    base_url = AUTH_SERVICE if service == "auth" else GAMMATRIX_CORE
    full_url = f"{base_url}{url}"

    cmd = ["curl", "-s", "-w", "\n%{http_code}", "-X", method, full_url]

    if headers:
        for h in headers:
            cmd.extend(["-H", h])

    if data:
        cmd.extend(["-H", "Content-Type: application/json"])
        cmd.extend(["-d", json.dumps(data)])

    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
        output = result.stdout.strip()
        lines = output.rsplit('\n', 1)
        body = lines[0] if len(lines) > 1 else ""
        status_code = int(lines[-1]) if lines[-1].isdigit() else 0

        try:
            body_json = json.loads(body) if body else {}
        except:
            body_json = {"raw": body}

        return {"status": status_code, "body": body_json}
    except Exception as e:
        return {"status": 0, "body": {"error": str(e)}}

def decode_jwt(token):
    """Decode JWT payload (base64)"""
    import base64
    try:
        parts = token.split('.')
        if len(parts) >= 2:
            # Add padding
            payload = parts[1]
            payload += '=' * (4 - len(payload) % 4)
            decoded = base64.urlsafe_b64decode(payload)
            return json.loads(decoded)
    except:
        pass
    return {}

def test(name, expected_status, actual_status, expected_condition=True, details=""):
    """Record test result"""
    passed = (actual_status == expected_status) and expected_condition
    status = "PASS" if passed else "FAIL"
    results.append({
        "name": name,
        "status": status,
        "expected": expected_status,
        "actual": actual_status,
        "details": details
    })
    mark = "[PASS]" if passed else "[FAIL]"
    print(f"  {mark} {name}: {status} (expected {expected_status}, got {actual_status})")
    if details:
        print(f"      {details}")
    return passed

print("=" * 60)
print("MULTI-TENANT PRE-PRODUCTION TEST SUITE")
print("=" * 60)

# ============================================
# SETUP: Create test users
# ============================================
print("\n[SETUP] Creating test users...")

# Register player in default tenant
player_default_data = {
    "email": f"testplayer_default_{TIMESTAMP}@test.com",
    "password": "Test123!",
    "firstName": "Test",
    "lastName": "PlayerDefault",
    "tenantId": "default"
}
resp = run_curl("POST", "/api/v1/auth/register", player_default_data,
                ["X-Tenant-ID: default"], "auth")
print(f"  Default player registration: {resp['status']}")

if resp['status'] == 201 or resp['status'] == 200:
    PLAYER_DEFAULT_TOKEN = resp['body'].get('accessToken', '')
    PLAYER_DEFAULT_ID = resp['body'].get('user', {}).get('id', '')
else:
    # Try login if already exists
    login_data = {"email": player_default_data["email"], "password": "Test123!", "tenantId": "default"}
    resp = run_curl("POST", "/api/v1/auth/login", login_data, ["X-Tenant-ID: default"], "auth")
    PLAYER_DEFAULT_TOKEN = resp['body'].get('accessToken', '')
    PLAYER_DEFAULT_ID = resp['body'].get('user', {}).get('id', '')
    print(f"  Default player login: {resp['status']}")

# Register player in casino-royale tenant
player_cr_data = {
    "email": f"testplayer_cr_{TIMESTAMP}@test.com",
    "password": "Test123!",
    "firstName": "Test",
    "lastName": "PlayerCR",
    "tenantId": "casino-royale"
}
resp = run_curl("POST", "/api/v1/auth/register", player_cr_data,
                ["X-Tenant-ID: casino-royale"], "auth")
print(f"  Casino-royale player registration: {resp['status']}")

if resp['status'] == 201 or resp['status'] == 200:
    PLAYER_CR_TOKEN = resp['body'].get('accessToken', '')
    PLAYER_CR_ID = resp['body'].get('user', {}).get('id', '')
else:
    login_data = {"email": player_cr_data["email"], "password": "Test123!", "tenantId": "casino-royale"}
    resp = run_curl("POST", "/api/v1/auth/login", login_data, ["X-Tenant-ID: casino-royale"], "auth")
    PLAYER_CR_TOKEN = resp['body'].get('accessToken', '')
    PLAYER_CR_ID = resp['body'].get('user', {}).get('id', '')
    print(f"  Casino-royale player login: {resp['status']}")

print(f"\n  Default Player ID: {PLAYER_DEFAULT_ID}")
print(f"  Casino-Royale Player ID: {PLAYER_CR_ID}")

# ============================================
# CATEGORY 1: AUTH TESTS
# ============================================
print("\n" + "=" * 60)
print("CATEGORY 1: AUTH TESTS")
print("=" * 60)

# TC-MT-AUTH-001: JWT Payload Validation
print("\n[TC-MT-AUTH-001] JWT Payload Structure")
if PLAYER_DEFAULT_TOKEN:
    payload = decode_jwt(PLAYER_DEFAULT_TOKEN)
    has_sub = 'sub' in payload
    has_email = 'email' in payload
    has_type = 'type' in payload
    has_tenant = 'tenantId' in payload
    has_roles = 'roles' in payload

    test("JWT has 'sub' field", True, has_sub, True, f"sub={payload.get('sub', 'MISSING')}")
    test("JWT has 'email' field", True, has_email, True, f"email={payload.get('email', 'MISSING')}")
    test("JWT has 'type' field", True, has_type, True, f"type={payload.get('type', 'MISSING')}")
    test("JWT has 'tenantId' field", True, has_tenant, True, f"tenantId={payload.get('tenantId', 'MISSING')}")
    test("JWT has 'roles' field", True, has_roles, True, f"roles={payload.get('roles', 'MISSING')}")
    test("JWT tenantId matches request", "default", payload.get('tenantId'), True)
else:
    test("Player token obtained", True, False)

# TC-MT-AUTH-002: Cross-tenant login isolation
print("\n[TC-MT-AUTH-002] Cross-Tenant Login Isolation")
# Try to login default tenant player from casino-royale tenant context
wrong_tenant_login = {
    "email": player_default_data["email"],
    "password": "Test123!",
    "tenantId": "casino-royale"
}
resp = run_curl("POST", "/api/v1/auth/login", wrong_tenant_login,
                ["X-Tenant-ID: casino-royale"], "auth")
# Accept 401 (Unauthorized) or 403 (Forbidden) - both are correct rejections
is_rejected = resp['status'] in [401, 403]
test("Wrong tenant login rejected (401/403)", True, is_rejected, True,
     f"Response: {resp['status']} - {resp['body'].get('message', resp['body'])}")

# ============================================
# CATEGORY 4: SECURITY REGRESSION TESTS
# ============================================
print("\n" + "=" * 60)
print("CATEGORY 4: SECURITY TESTS")
print("=" * 60)

# TC-MT-SEC-001: Player accessing own data
print("\n[TC-MT-SEC-001] Player Self-Access")
if PLAYER_DEFAULT_TOKEN:
    resp = run_curl("GET", "/api/v1/players/me", None,
                    [f"Authorization: Bearer {PLAYER_DEFAULT_TOKEN}"], "gammatrix")
    test("Player can access /players/me", 200, resp['status'], True,
         f"Response: id={resp['body'].get('id', 'N/A')}")

# TC-MT-SEC-002: Player accessing other player (same tenant)
print("\n[TC-MT-SEC-002] Player Cross-Access (Same Tenant)")
if PLAYER_DEFAULT_TOKEN:
    # Use a random UUID that's not the player's own ID
    other_player_id = "f5492566-952a-4118-80fc-a15fbe15fdbf"
    resp = run_curl("GET", f"/api/v1/players/{other_player_id}", None,
                    [f"Authorization: Bearer {PLAYER_DEFAULT_TOKEN}"], "gammatrix")
    test("Player cannot access other player (same tenant)", 403, resp['status'], True,
         f"Response: {resp['body'].get('message', resp['body'])}")

# TC-MT-SEC-003: Player accessing other player (cross-tenant)
print("\n[TC-MT-SEC-003] Player Cross-Tenant Access")
if PLAYER_DEFAULT_TOKEN and PLAYER_CR_ID:
    resp = run_curl("GET", f"/api/v1/players/{PLAYER_CR_ID}", None,
                    [f"Authorization: Bearer {PLAYER_DEFAULT_TOKEN}"], "gammatrix")
    test("Default player cannot access casino-royale player", 403, resp['status'], True,
         f"Response: {resp['body'].get('message', resp['body'])}")

if PLAYER_CR_TOKEN and PLAYER_DEFAULT_ID:
    resp = run_curl("GET", f"/api/v1/players/{PLAYER_DEFAULT_ID}", None,
                    [f"Authorization: Bearer {PLAYER_CR_TOKEN}"], "gammatrix")
    test("Casino-royale player cannot access default player", 403, resp['status'], True,
         f"Response: {resp['body'].get('message', resp['body'])}")

# TC-MT-SEC-004: Unauthenticated access
print("\n[TC-MT-SEC-004] Unauthenticated Access")
resp = run_curl("GET", "/api/v1/players/me", None, None, "gammatrix")
test("Unauthenticated access rejected", 401, resp['status'], True,
     f"Response: {resp['body'].get('message', resp['body'])}")

# TC-MT-SEC-005: Player update cross-tenant
print("\n[TC-MT-SEC-005] Player Update Cross-Tenant")
if PLAYER_DEFAULT_TOKEN and PLAYER_CR_ID:
    update_data = {"firstName": "Hacked"}
    resp = run_curl("PUT", f"/api/v1/players/{PLAYER_CR_ID}", update_data,
                    [f"Authorization: Bearer {PLAYER_DEFAULT_TOKEN}"], "gammatrix")
    test("Cannot update cross-tenant player", 403, resp['status'], True,
         f"Response: {resp['body'].get('message', resp['body'])}")

# ============================================
# CATEGORY 5: DATA INTEGRITY TESTS
# ============================================
print("\n" + "=" * 60)
print("CATEGORY 5: DATA INTEGRITY TESTS")
print("=" * 60)

# TC-MT-DATA-001: tenantId modification prevention
print("\n[TC-MT-DATA-001] TenantId Modification Prevention")
if PLAYER_DEFAULT_TOKEN and PLAYER_DEFAULT_ID:
    update_data = {"tenantId": "casino-royale"}  # Try to change tenant
    resp = run_curl("PUT", f"/api/v1/players/{PLAYER_DEFAULT_ID}", update_data,
                    [f"Authorization: Bearer {PLAYER_DEFAULT_TOKEN}"], "gammatrix")
    # Should either return 400 (Bad Request) or ignore tenantId change
    is_blocked = resp['status'] in [400, 403] or (resp['status'] == 200 and resp['body'].get('tenantId') != 'casino-royale')
    test("TenantId modification blocked", True, is_blocked, True,
         f"Response: {resp['status']} - {resp['body']}")

# TC-MT-DATA-002: Registration without tenantId
print("\n[TC-MT-DATA-002] Registration TenantId Handling")
no_tenant_data = {
    "email": f"notenant_{TIMESTAMP}@test.com",
    "password": "Test123!",
    "firstName": "No",
    "lastName": "Tenant"
    # tenantId omitted
}
resp = run_curl("POST", "/api/v1/auth/register", no_tenant_data, [], "auth")
if resp['status'] in [200, 201]:
    # Check if default tenant was assigned
    user = resp['body'].get('user', {})
    has_tenant = user.get('tenantId') is not None
    test("Registration assigns tenantId", True, has_tenant, True,
         f"tenantId={user.get('tenantId', 'NONE')}")
else:
    test("Registration without tenantId rejected", 400, resp['status'], True,
         f"Response: {resp['body'].get('message', resp['body'])}")

# ============================================
# SUMMARY
# ============================================
print("\n" + "=" * 60)
print("TEST SUMMARY")
print("=" * 60)

passed = sum(1 for r in results if r['status'] == 'PASS')
failed = sum(1 for r in results if r['status'] == 'FAIL')
total = len(results)

print(f"\nTotal: {total}, Passed: {passed}, Failed: {failed}")
print(f"Pass Rate: {passed/total*100:.1f}%")

if failed > 0:
    print("\nFailed Tests:")
    for r in results:
        if r['status'] == 'FAIL':
            print(f"  - {r['name']}: expected {r['expected']}, got {r['actual']}")

print("\n" + "=" * 60)
sys.exit(0 if failed == 0 else 1)
