/**
 * Tenant Service Test Suite Organization
 *
 * This test suite has been split into focused test files for better maintainability:
 *
 * - tenant.service.create.spec.ts    - Tenant creation tests
 * - tenant.service.crud.spec.ts      - CRUD operations (findAll, findOne, update, delete)
 * - tenant.service.lifecycle.spec.ts - Lifecycle operations (activate, suspend)
 * - tenant.service.config.spec.ts    - Configuration and branding tests
 * - tenant.test-utils.ts             - Shared test utilities and mocks
 *
 * To run all tenant service tests:
 *   npm test -- --testPathPattern="tenant.service"
 *
 * To run specific test file:
 *   npm test -- --testPathPattern="tenant.service.create"
 */

export * from './tenant.test-utils';
