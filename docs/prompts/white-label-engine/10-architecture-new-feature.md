# Architecture Design Prompt - New Feature

## Purpose
Design new features for white-label-engine following existing patterns.

## Prompt Template

```
Design [feature name] for white-label-engine:

Requirements:
- [Specific requirements]
- Must integrate with existing multi-tenant architecture
- Must emit Kafka events for other services

Existing architecture context:
- NestJS modular structure (modules/, shared/, common/)
- TypeORM entities with tenant_id for isolation
- Kafka for async events (KafkaProducerService)
- Bull queues for background jobs
- Auth via JWT (auth-service) or API keys

Provide:
1. **Module structure**
   - New entities with relationships
   - Service methods
   - Controller endpoints
   - DTOs for request/response

2. **Database schema**
   - Table structure with indexes
   - Foreign keys and constraints
   - Migration script

3. **Integration points**
   - Kafka events to emit
   - External services to call
   - Guards/middleware needed

4. **API design**
   - Endpoint paths (following /api/v1/ pattern)
   - Request/response examples
   - Error responses

5. **Security considerations**
   - Tenant isolation requirements
   - Authentication method
   - Rate limiting needs
```

## Existing Patterns to Follow

### Module Structure
```
src/modules/[feature]/
├── entities/
│   └── [feature].entity.ts
├── dto/
│   ├── create-[feature].dto.ts
│   └── update-[feature].dto.ts
├── [feature].service.ts
├── [feature].controller.ts
└── [feature].module.ts
```

### Entity Pattern
```typescript
@Entity('table_name')
export class Feature {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  tenantId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
```

### Controller Pattern
```typescript
@Controller('api/v1/features')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FeatureController {
  @Post()
  @Roles('ADMIN')
  create(@Body() dto: CreateFeatureDto) {}

  @Get()
  findAll(@Query() query: PaginationDto) {}
}
```
