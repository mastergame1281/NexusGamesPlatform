# Scalability Review Prompt - White-Label-Engine

## Purpose
Review and improve white-label-engine scalability.

## Prompt Template

```
Review white-label-engine for scalability:

Current state:
- Shared schema multi-tenancy (row-level tenant_id)
- PostgreSQL single database
- Redis for queues (Bull) and caching
- Kafka for event streaming

Evaluate for scaling to:
- 1000+ tenants
- 100,000+ API calls/day per tenant
- 10+ instances (horizontal scaling)

Analysis areas:
1. **Database**
   - Query performance with large tenant count
   - Index efficiency (tenant_id composite indexes)
   - Connection pooling settings
   - Read replicas needed?

2. **Caching strategy**
   - Tenant config caching (frequently accessed)
   - API key validation caching
   - Theme/asset caching

3. **Rate limiting**
   - Distributed rate limiting across instances
   - Redis-based counter synchronization

4. **Background jobs**
   - Bull queue scaling
   - Job retry and dead letter handling

5. **Stateless design**
   - Session storage (JWT stateless)
   - File uploads (S3 vs local)

Provide recommendations with trade-offs.
```

## Current Bottlenecks to Analyze

| Component | Current | Scalability Concern |
|-----------|---------|---------------------|
| Database | Single PostgreSQL | Connection limits, query performance |
| Redis | Single instance | Memory limits, failover |
| File storage | Local disk | No shared access across instances |
| API keys | DB lookup per request | Latency at scale |

## Scaling Strategies

### Database
- Read replicas for GET operations
- Connection pooling (pgbouncer)
- Partition by tenant_id for large tables

### Caching
- Redis cluster for distributed caching
- Cache tenant configs (TTL 5 min)
- Cache API key validation (TTL 1 min)

### Horizontal Scaling
- Stateless services (no session state)
- Shared Redis for rate limiting
- S3 for file uploads
