# Code Review Report: TenantService

**File:** `agents/white-label-engine/src/modules/tenant/tenant.service.ts`
**Reviewed:** 2024
**Reviewer:** Automated Code Review

---

## Summary

| Category | Issues Found |
|----------|--------------|
| Critical | 0 |
| High | 3 |
| Medium | 5 |
| Low | 4 |
| **Total** | **12** |

---

## Issues Found

### HIGH Severity

#### 1. Missing Transaction for Multi-Step Create Operation
**Line:** 21-59
**Problem:** The `create()` method performs multiple database operations (create tenant, config, theme) without a transaction. If any step fails, the database can be left in an inconsistent state.

**Current Code:**
```typescript
const savedTenant = await this.tenantRepository.save(tenant);
await this.createDefaultConfig(savedTenant.id);
await this.createDefaultTheme(savedTenant.id, createTenantDto.name);
```

**Recommended Fix:**
```typescript
async create(createTenantDto: CreateTenantDto): Promise<Tenant> {
  return this.tenantRepository.manager.transaction(async (transactionalEntityManager) => {
    // Check for existing tenant...

    const tenant = transactionalEntityManager.create(Tenant, {
      ...createTenantDto,
      resourceLimits: createTenantDto.resourceLimits || this.getDefaultResourceLimits(createTenantDto.tier || TenantTier.FREE),
      status: TenantStatus.PENDING,
      isActive: false,
    });

    const savedTenant = await transactionalEntityManager.save(tenant);
    await this.createDefaultConfig(savedTenant.id, transactionalEntityManager);
    await this.createDefaultTheme(savedTenant.id, createTenantDto.name, transactionalEntityManager);

    return savedTenant;
  });
}
```

---

#### 2. No Event Emission for Tenant Lifecycle Changes
**Lines:** 147-181 (activate, suspend, delete)
**Problem:** Tenant state changes don't emit Kafka events for other services to react to. This breaks the event-driven architecture pattern.

**Recommended Fix:**
```typescript
async activate(id: string): Promise<Tenant> {
  const tenant = await this.findOne(id);
  // ... existing logic ...
  const savedTenant = await this.tenantRepository.save(tenant);

  // Emit event for other services
  await this.kafkaProducer.emit('tenant.activated', {
    tenantId: savedTenant.id,
    activatedAt: savedTenant.activatedAt,
    timestamp: new Date().toISOString(),
  });

  return savedTenant;
}
```

---

#### 3. Potential Race Condition in Uniqueness Check
**Lines:** 23-41
**Problem:** The uniqueness check and insert are not atomic. Two concurrent requests could pass the check and both attempt to insert, causing one to fail with a database constraint error rather than a clean `ConflictException`.

**Recommended Fix:**
- Add unique constraints at the database level (likely already exists)
- Wrap in a transaction with serializable isolation, OR
- Catch unique constraint violations and convert to `ConflictException`:

```typescript
async create(createTenantDto: CreateTenantDto): Promise<Tenant> {
  try {
    // ... existing logic ...
    return await this.tenantRepository.save(tenant);
  } catch (error) {
    if (error.code === '23505') { // PostgreSQL unique violation
      throw new ConflictException('Tenant with this slug, subdomain, or email already exists');
    }
    throw error;
  }
}
```

---

### MEDIUM Severity

#### 4. Search Query Vulnerable to Performance Issues
**Lines:** 73-78
**Problem:** The `ILIKE` search across multiple columns without proper indexes can cause full table scans on large datasets.

**Current Code:**
```typescript
query.andWhere(
  '(tenant.name ILIKE :search OR tenant.slug ILIKE :search OR tenant.ownerEmail ILIKE :search)',
  { search: `%${filters.search}%` }
);
```

**Recommendation:**
- Add GIN indexes for text search columns
- Consider using PostgreSQL full-text search for better performance
- Add pagination to limit result size:

```sql
CREATE INDEX idx_tenants_name_gin ON tenants USING gin (name gin_trgm_ops);
CREATE INDEX idx_tenants_slug_gin ON tenants USING gin (slug gin_trgm_ops);
```

---

#### 5. Missing Pagination in findAll
**Lines:** 62-83
**Problem:** `findAll()` returns all matching tenants without pagination, which can cause memory issues and slow responses with many tenants.

**Recommended Fix:**
```typescript
async findAll(filters?: {
  status?: TenantStatus;
  tier?: TenantTier;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ data: Tenant[]; total: number; page: number; limit: number }> {
  const page = filters?.page || 1;
  const limit = Math.min(filters?.limit || 20, 100); // Max 100 per page

  const query = this.tenantRepository.createQueryBuilder('tenant');
  // ... existing filters ...

  const [data, total] = await query
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  return { data, total, page, limit };
}
```

---

#### 6. Eager Loading in findOne May Cause Performance Issues
**Lines:** 86-89
**Problem:** Always loading all relations (`domains`, `theme`, `config`, `assets`) even when not needed adds unnecessary database queries.

**Recommendation:**
- Make relations optional based on use case
- Use query builder with selective joins:

```typescript
async findOne(id: string, options?: { includeRelations?: boolean }): Promise<Tenant> {
  const relations = options?.includeRelations
    ? ['domains', 'theme', 'config', 'assets']
    : [];

  const tenant = await this.tenantRepository.findOne({
    where: { id },
    relations,
  });
  // ...
}
```

---

#### 7. Deep Merge in updateConfig Could Override Unintended Fields
**Lines:** 211-246
**Problem:** The shallow spread for nested objects could unexpectedly override fields not in the update request.

**Example Issue:**
```typescript
// If config.featureFlags = { kyc: true, casino: true, bonusEngine: false }
// And updateData.featureFlags = { bonusEngine: true }
// Result preserves existing flags correctly

// BUT if updateData.featureFlags = undefined explicitly passed
// The spread won't override, but the check allows it through
```

**Recommendation:** Use a proper deep merge utility:
```typescript
import { merge } from 'lodash';

// In updateConfig:
merge(config, updateData);
return this.configRepository.save(config);
```

---

#### 8. Hard-coded Currency Names
**Lines:** 381-395
**Problem:** Currency names are hard-coded, making it difficult to support additional currencies or localization.

**Recommendation:**
- Move to configuration or database
- Use a currency library like `currency-codes`:

```typescript
import * as currencyCodes from 'currency-codes';

private getCurrencyName(code: string): string {
  return currencyCodes.code(code)?.currency || code;
}
```

---

### LOW Severity

#### 9. Magic Numbers for Resource Limits
**Lines:** 397-434
**Problem:** Resource limit values are hard-coded. Changes require code modifications and redeployment.

**Recommendation:**
- Move to configuration file or database
- Allow runtime configuration via admin API

---

#### 10. Missing Input Validation on Nested Objects
**Lines:** 348-378 (updateCurrencies)
**Problem:** The `currencies` array isn't validated for required fields before processing.

**Recommendation:**
```typescript
async updateCurrencies(tenantId: string, currencies: CurrencyDto[]): Promise<any[]> {
  // Validate each currency
  currencies.forEach(c => {
    if (!c.code || typeof c.code !== 'string' || c.code.length !== 3) {
      throw new BadRequestException(`Invalid currency code: ${c.code}`);
    }
  });
  // ... existing logic ...
}
```

---

#### 11. Inconsistent Error Messages
**Lines:** 91, 105, 118, 191, 259
**Problem:** Error messages don't include the identifier that wasn't found, making debugging harder.

**Current:**
```typescript
throw new NotFoundException('Tenant not found');
```

**Recommended:**
```typescript
throw new NotFoundException(`Tenant with ID ${id} not found`);
throw new NotFoundException(`Tenant with slug '${slug}' not found`);
```

---

#### 12. Missing Soft Delete Filter
**Lines:** 62-83, 98-109, 111-122
**Problem:** Queries don't explicitly filter out soft-deleted tenants (where `deletedAt` is not null).

**Recommendation:**
- Ensure TypeORM is configured with global soft delete filter, OR
- Add explicit filter:

```typescript
async findBySlug(slug: string): Promise<Tenant> {
  const tenant = await this.tenantRepository.findOne({
    where: { slug, deletedAt: IsNull() }, // Add soft delete filter
    relations: ['theme', 'config'],
  });
  // ...
}
```

---

## Positive Observations

1. **Good use of DTOs** - Input validation via class-validator decorators
2. **Clean separation of concerns** - Config and theme operations separated from core tenant operations
3. **Defensive coding** - Uniqueness checks before database operations
4. **Tier-based defaults** - Resource limits automatically set based on tier
5. **Deep merge for updates** - Preserves existing nested configuration values

---

## Recommendations Summary

| Priority | Action |
|----------|--------|
| High | Add transactions for multi-step operations |
| High | Implement Kafka event emission for lifecycle changes |
| High | Handle unique constraint violations gracefully |
| Medium | Add pagination to list endpoints |
| Medium | Optimize search queries with proper indexes |
| Medium | Make relation loading optional |
| Low | Externalize configuration values |
| Low | Improve error messages with identifiers |
