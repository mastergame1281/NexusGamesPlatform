import {
  APIContract,
  ContractEndpoint,
  ContractEvent,
  FieldSchema,
  ValidationResult,
  ValidationError,
  ValidationWarning,
} from './types';

/**
 * Validates API contracts between agents
 */
export class ContractValidator {
  /**
   * Validate a complete contract
   */
  async validate(contract: APIContract): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // Validate basic contract structure
    this.validateContractStructure(contract, errors);

    // Validate endpoints
    for (const endpoint of contract.endpoints) {
      this.validateEndpoint(endpoint, contract, errors, warnings);
    }

    // Validate events
    for (const event of contract.events) {
      this.validateEvent(event, errors, warnings);
    }

    // Validate examples if required
    if (contract.validation.requireExamples) {
      this.validateExamples(contract, errors);
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Validate contract structure
   */
  private validateContractStructure(
    contract: APIContract,
    errors: ValidationError[]
  ): void {
    if (!contract.id || contract.id.trim() === '') {
      errors.push({
        field: 'id',
        message: 'Contract ID is required',
        code: 'MISSING_ID',
        severity: 'error',
      });
    }

    if (!contract.version || contract.version.trim() === '') {
      errors.push({
        field: 'version',
        message: 'Contract version is required',
        code: 'MISSING_VERSION',
        severity: 'error',
      });
    } else if (!/^\d+\.\d+\.\d+$/.test(contract.version)) {
      errors.push({
        field: 'version',
        message: 'Contract version must follow semver format (e.g., 1.0.0)',
        code: 'INVALID_VERSION_FORMAT',
        severity: 'error',
      });
    }

    if (!contract.provider || contract.provider.trim() === '') {
      errors.push({
        field: 'provider',
        message: 'Provider agent ID is required',
        code: 'MISSING_PROVIDER',
        severity: 'error',
      });
    }

    if (!contract.consumer || contract.consumer.trim() === '') {
      errors.push({
        field: 'consumer',
        message: 'Consumer agent ID is required',
        code: 'MISSING_CONSUMER',
        severity: 'error',
      });
    }
  }

  /**
   * Validate an endpoint definition
   */
  private validateEndpoint(
    endpoint: ContractEndpoint,
    contract: APIContract,
    errors: ValidationError[],
    warnings: ValidationWarning[]
  ): void {
    const prefix = `endpoints.${endpoint.path}`;

    if (!endpoint.path || endpoint.path.trim() === '') {
      errors.push({
        field: `${prefix}.path`,
        message: 'Endpoint path is required',
        code: 'MISSING_PATH',
        severity: 'error',
      });
    } else if (!endpoint.path.startsWith('/')) {
      errors.push({
        field: `${prefix}.path`,
        message: 'Endpoint path must start with /',
        code: 'INVALID_PATH_FORMAT',
        severity: 'error',
      });
    }

    if (!endpoint.description || endpoint.description.trim() === '') {
      warnings.push({
        field: `${prefix}.description`,
        message: 'Endpoint description is recommended',
        code: 'MISSING_DESCRIPTION',
        severity: 'warning',
      });
    }

    // Validate request schema
    if (endpoint.request) {
      if (endpoint.request.params) {
        this.validateSchema(
          endpoint.request.params,
          `${prefix}.request.params`,
          errors
        );
      }
      if (endpoint.request.query) {
        this.validateSchema(
          endpoint.request.query,
          `${prefix}.request.query`,
          errors
        );
      }
      if (endpoint.request.body) {
        this.validateSchema(
          endpoint.request.body,
          `${prefix}.request.body`,
          errors
        );
      }
    }

    // Validate response schema
    if (!endpoint.response) {
      errors.push({
        field: `${prefix}.response`,
        message: 'Response definition is required',
        code: 'MISSING_RESPONSE',
        severity: 'error',
      });
    } else {
      if (!endpoint.response.body) {
        errors.push({
          field: `${prefix}.response.body`,
          message: 'Response body schema is required',
          code: 'MISSING_RESPONSE_BODY',
          severity: 'error',
        });
      } else {
        this.validateSchema(
          endpoint.response.body,
          `${prefix}.response.body`,
          errors
        );
      }
    }

    // Validate examples
    if (endpoint.examples.length === 0 && contract.validation.requireExamples) {
      warnings.push({
        field: `${prefix}.examples`,
        message: 'At least one example is recommended',
        code: 'MISSING_EXAMPLES',
        severity: 'warning',
      });
    }
  }

  /**
   * Validate an event definition
   */
  private validateEvent(
    event: ContractEvent,
    errors: ValidationError[],
    warnings: ValidationWarning[]
  ): void {
    const prefix = `events.${event.name}`;

    if (!event.name || event.name.trim() === '') {
      errors.push({
        field: `${prefix}.name`,
        message: 'Event name is required',
        code: 'MISSING_NAME',
        severity: 'error',
      });
    }

    if (!event.topic || event.topic.trim() === '') {
      errors.push({
        field: `${prefix}.topic`,
        message: 'Event topic is required',
        code: 'MISSING_TOPIC',
        severity: 'error',
      });
    }

    if (!event.description || event.description.trim() === '') {
      warnings.push({
        field: `${prefix}.description`,
        message: 'Event description is recommended',
        code: 'MISSING_DESCRIPTION',
        severity: 'warning',
      });
    }

    this.validateSchema(event.schema, `${prefix}.schema`, errors);
  }

  /**
   * Validate a schema definition
   */
  private validateSchema(
    schema: Record<string, FieldSchema>,
    prefix: string,
    errors: ValidationError[]
  ): void {
    for (const [fieldName, fieldSchema] of Object.entries(schema)) {
      const fieldPrefix = `${prefix}.${fieldName}`;

      if (!fieldSchema.type) {
        errors.push({
          field: fieldPrefix,
          message: 'Field type is required',
          code: 'MISSING_TYPE',
          severity: 'error',
        });
      }

      // Validate array items
      if (fieldSchema.type === 'array' && !fieldSchema.items) {
        errors.push({
          field: fieldPrefix,
          message: 'Array fields must define items schema',
          code: 'MISSING_ARRAY_ITEMS',
          severity: 'error',
        });
      }

      // Validate object properties
      if (fieldSchema.type === 'object' && !fieldSchema.properties) {
        errors.push({
          field: fieldPrefix,
          message: 'Object fields must define properties schema',
          code: 'MISSING_OBJECT_PROPERTIES',
          severity: 'error',
        });
      } else if (fieldSchema.type === 'object' && fieldSchema.properties) {
        this.validateSchema(fieldSchema.properties, fieldPrefix, errors);
      }

      // Validate string constraints
      if (fieldSchema.type === 'string') {
        if (fieldSchema.minLength && fieldSchema.maxLength) {
          if (fieldSchema.minLength > fieldSchema.maxLength) {
            errors.push({
              field: fieldPrefix,
              message: 'minLength cannot be greater than maxLength',
              code: 'INVALID_LENGTH_CONSTRAINTS',
              severity: 'error',
            });
          }
        }
      }

      // Validate number constraints
      if (fieldSchema.type === 'number') {
        if (fieldSchema.min !== undefined && fieldSchema.max !== undefined) {
          if (fieldSchema.min > fieldSchema.max) {
            errors.push({
              field: fieldPrefix,
              message: 'min cannot be greater than max',
              code: 'INVALID_NUMBER_CONSTRAINTS',
              severity: 'error',
            });
          }
        }
      }
    }
  }

  /**
   * Validate examples
   */
  private validateExamples(
    contract: APIContract,
    errors: ValidationError[]
  ): void {
    for (const endpoint of contract.endpoints) {
      if (endpoint.examples.length === 0) {
        errors.push({
          field: `endpoints.${endpoint.path}.examples`,
          message: 'At least one example is required',
          code: 'MISSING_REQUIRED_EXAMPLES',
          severity: 'error',
        });
      }
    }
  }

  /**
   * Compare two contracts for compatibility
   */
  async compareContracts(
    oldContract: APIContract,
    newContract: APIContract
  ): Promise<{
    compatible: boolean;
    breakingChanges: string[];
    warnings: string[];
  }> {
    const breakingChanges: string[] = [];
    const warnings: string[] = [];

    // Check version
    const oldVersion = this.parseVersion(oldContract.version);
    const newVersion = this.parseVersion(newContract.version);

    if (newVersion.major > oldVersion.major) {
      warnings.push(
        `Major version bump detected (${oldContract.version} -> ${newContract.version})`
      );
    }

    // Check for removed endpoints
    for (const oldEndpoint of oldContract.endpoints) {
      const newEndpoint = newContract.endpoints.find(
        (e) => e.path === oldEndpoint.path && e.method === oldEndpoint.method
      );
      if (!newEndpoint) {
        breakingChanges.push(
          `Endpoint removed: ${oldEndpoint.method} ${oldEndpoint.path}`
        );
      } else {
        // Check for breaking changes in endpoint
        this.compareEndpoints(oldEndpoint, newEndpoint, breakingChanges, warnings);
      }
    }

    // Check for removed required events
    for (const oldEvent of oldContract.events) {
      if (oldEvent.required) {
        const newEvent = newContract.events.find((e) => e.name === oldEvent.name);
        if (!newEvent) {
          breakingChanges.push(`Required event removed: ${oldEvent.name}`);
        }
      }
    }

    return {
      compatible: breakingChanges.length === 0,
      breakingChanges,
      warnings,
    };
  }

  /**
   * Compare two endpoints for breaking changes
   */
  private compareEndpoints(
    oldEndpoint: ContractEndpoint,
    newEndpoint: ContractEndpoint,
    breakingChanges: string[],
    warnings: string[]
  ): void {
    const prefix = `${oldEndpoint.method} ${oldEndpoint.path}`;

    // Check response structure
    if (oldEndpoint.response && newEndpoint.response) {
      // Response status change is breaking
      if (oldEndpoint.response.status !== newEndpoint.response.status) {
        breakingChanges.push(
          `${prefix}: Response status changed (${oldEndpoint.response.status} -> ${newEndpoint.response.status})`
        );
      }
    }

    // Check for new required request fields (breaking)
    if (oldEndpoint.request && newEndpoint.request) {
      const oldRequired = this.getRequiredFields(oldEndpoint.request.body || {});
      const newRequired = this.getRequiredFields(newEndpoint.request.body || {});

      for (const field of newRequired) {
        if (!oldRequired.includes(field)) {
          breakingChanges.push(
            `${prefix}: New required request field: ${field}`
          );
        }
      }
    }
  }

  /**
   * Get required fields from schema
   */
  private getRequiredFields(schema: Record<string, FieldSchema>): string[] {
    const required: string[] = [];
    for (const [field, fieldSchema] of Object.entries(schema)) {
      if (fieldSchema.required) {
        required.push(field);
      }
    }
    return required;
  }

  /**
   * Parse semver version
   */
  private parseVersion(version: string): { major: number; minor: number; patch: number } {
    const parts = version.split('.').map(Number);
    return {
      major: parts[0] || 0,
      minor: parts[1] || 0,
      patch: parts[2] || 0,
    };
  }
}
