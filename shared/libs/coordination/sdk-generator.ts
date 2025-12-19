import * as fs from 'fs';
import * as path from 'path';
import {
  APIContract,
  ContractEndpoint,
  ContractEvent,
  FieldSchema,
} from './types';

/**
 * SDK generation options
 */
export interface SDKGeneratorOptions {
  outputDir: string;
  language: 'typescript' | 'javascript';
  includeTypes: boolean;
  includeExamples: boolean;
  clientName?: string;
}

/**
 * Generated SDK metadata
 */
export interface GeneratedSDK {
  contractId: string;
  version: string;
  language: string;
  files: GeneratedFile[];
  generatedAt: Date;
}

export interface GeneratedFile {
  name: string;
  path: string;
  content: string;
  type: 'client' | 'types' | 'events' | 'index';
}

/**
 * Default SDK generation options
 */
export const DEFAULT_SDK_OPTIONS: SDKGeneratorOptions = {
  outputDir: './generated-sdk',
  language: 'typescript',
  includeTypes: true,
  includeExamples: true,
};

/**
 * Generates TypeScript/JavaScript SDK from API contracts
 */
export class SDKGenerator {
  private options: SDKGeneratorOptions;

  constructor(options: Partial<SDKGeneratorOptions> = {}) {
    this.options = { ...DEFAULT_SDK_OPTIONS, ...options };
  }

  /**
   * Generate SDK from contract
   */
  async generate(contract: APIContract): Promise<GeneratedSDK> {
    const files: GeneratedFile[] = [];
    const clientName = this.options.clientName || this.toClientName(contract.provider);

    // Generate types file
    if (this.options.includeTypes && this.options.language === 'typescript') {
      files.push(this.generateTypesFile(contract, clientName));
    }

    // Generate client file
    files.push(this.generateClientFile(contract, clientName));

    // Generate events file if there are events
    if (contract.events.length > 0) {
      files.push(this.generateEventsFile(contract, clientName));
    }

    // Generate index file
    files.push(this.generateIndexFile(contract, clientName, files));

    // Write files to disk
    await this.writeFiles(files, contract.id);

    return {
      contractId: contract.id,
      version: contract.version,
      language: this.options.language,
      files,
      generatedAt: new Date(),
    };
  }

  /**
   * Generate TypeScript types from contract schema
   */
  private generateTypesFile(contract: APIContract, clientName: string): GeneratedFile {
    const lines: string[] = [
      '// Auto-generated types from API contract',
      `// Contract: ${contract.id} v${contract.version}`,
      `// Generated: ${new Date().toISOString()}`,
      '',
      '/* eslint-disable @typescript-eslint/no-explicit-any */',
      '',
    ];

    // Generate request/response types for each endpoint
    for (const endpoint of contract.endpoints) {
      const baseName = this.toTypeName(endpoint.path, endpoint.method);

      // Request type
      if (endpoint.request) {
        lines.push(`export interface ${baseName}Request {`);
        if (endpoint.request.params) {
          lines.push('  params: {');
          lines.push(...this.schemaToTypeLines(endpoint.request.params, 4));
          lines.push('  };');
        }
        if (endpoint.request.query) {
          lines.push('  query?: {');
          lines.push(...this.schemaToTypeLines(endpoint.request.query, 4));
          lines.push('  };');
        }
        if (endpoint.request.body) {
          lines.push('  body: {');
          lines.push(...this.schemaToTypeLines(endpoint.request.body, 4));
          lines.push('  };');
        }
        lines.push('}');
        lines.push('');
      }

      // Response type
      lines.push(`export interface ${baseName}Response {`);
      lines.push(...this.schemaToTypeLines(endpoint.response.body, 2));
      lines.push('}');
      lines.push('');
    }

    // Generate event types
    for (const event of contract.events) {
      const eventTypeName = this.toTypeName(event.name);
      lines.push(`export interface ${eventTypeName}Event {`);
      lines.push(...this.schemaToTypeLines(event.schema, 2));
      lines.push('}');
      lines.push('');
    }

    // Client options type
    lines.push('export interface ClientOptions {');
    lines.push('  baseUrl: string;');
    lines.push('  timeout?: number;');
    lines.push('  headers?: Record<string, string>;');
    lines.push('  onError?: (error: Error) => void;');
    lines.push('}');
    lines.push('');

    return {
      name: `${clientName.toLowerCase()}.types.ts`,
      path: this.options.outputDir,
      content: lines.join('\n'),
      type: 'types',
    };
  }

  /**
   * Generate client file
   */
  private generateClientFile(contract: APIContract, clientName: string): GeneratedFile {
    const isTS = this.options.language === 'typescript';
    const ext = isTS ? '.ts' : '.js';
    const lines: string[] = [];

    // Imports
    if (isTS) {
      lines.push("import type { ClientOptions } from './types';");
      for (const endpoint of contract.endpoints) {
        const baseName = this.toTypeName(endpoint.path, endpoint.method);
        if (endpoint.request) {
          lines.push(`import type { ${baseName}Request, ${baseName}Response } from './types';`);
        } else {
          lines.push(`import type { ${baseName}Response } from './types';`);
        }
      }
      lines.push('');
    }

    // Client class
    lines.push('/**');
    lines.push(` * ${clientName} API Client`);
    lines.push(` * Generated from contract: ${contract.id} v${contract.version}`);
    lines.push(' */');
    lines.push(`export class ${clientName}Client {`);
    lines.push('  private baseUrl: string;');
    lines.push('  private timeout: number;');
    lines.push('  private headers: Record<string, string>;');
    lines.push('  private onError?: (error: Error) => void;');
    lines.push('');
    lines.push(`  constructor(options${isTS ? ': ClientOptions' : ''}) {`);
    lines.push("    this.baseUrl = options.baseUrl.replace(/\\/$/, '');");
    lines.push('    this.timeout = options.timeout || 30000;');
    lines.push("    this.headers = options.headers || { 'Content-Type': 'application/json' };");
    lines.push('    this.onError = options.onError;');
    lines.push('  }');
    lines.push('');

    // Generate method for each endpoint
    for (const endpoint of contract.endpoints) {
      lines.push(...this.generateEndpointMethod(endpoint, isTS));
    }

    // Private fetch helper
    lines.push('  private async fetch<T>(');
    lines.push('    method: string,');
    lines.push('    path: string,');
    lines.push('    options: { body?: any; headers?: Record<string, string> } = {}');
    lines.push(`  )${isTS ? ': Promise<T>' : ''} {`);
    lines.push('    const controller = new AbortController();');
    lines.push('    const timeoutId = setTimeout(() => controller.abort(), this.timeout);');
    lines.push('');
    lines.push('    try {');
    lines.push('      const response = await fetch(`${this.baseUrl}${path}`, {');
    lines.push('        method,');
    lines.push('        headers: { ...this.headers, ...options.headers },');
    lines.push('        body: options.body ? JSON.stringify(options.body) : undefined,');
    lines.push('        signal: controller.signal,');
    lines.push('      });');
    lines.push('');
    lines.push('      clearTimeout(timeoutId);');
    lines.push('');
    lines.push('      if (!response.ok) {');
    lines.push('        const error = new Error(`HTTP ${response.status}: ${response.statusText}`);');
    lines.push('        if (this.onError) this.onError(error);');
    lines.push('        throw error;');
    lines.push('      }');
    lines.push('');
    lines.push('      return response.json();');
    lines.push('    } catch (error) {');
    lines.push('      clearTimeout(timeoutId);');
    lines.push(`      if (this.onError && error instanceof Error) this.onError(error);`);
    lines.push('      throw error;');
    lines.push('    }');
    lines.push('  }');
    lines.push('}');
    lines.push('');

    return {
      name: `${clientName.toLowerCase()}.client${ext}`,
      path: this.options.outputDir,
      content: lines.join('\n'),
      type: 'client',
    };
  }

  /**
   * Generate method for a single endpoint
   */
  private generateEndpointMethod(endpoint: ContractEndpoint, isTS: boolean): string[] {
    const lines: string[] = [];
    const methodName = this.toMethodName(endpoint.path, endpoint.method);
    const baseName = this.toTypeName(endpoint.path, endpoint.method);
    const hasRequest = !!endpoint.request;

    lines.push('  /**');
    lines.push(`   * ${endpoint.description}`);
    lines.push(`   * ${endpoint.method} ${endpoint.path}`);
    lines.push('   */');

    // Method signature
    if (isTS) {
      if (hasRequest) {
        lines.push(`  async ${methodName}(request: ${baseName}Request): Promise<${baseName}Response> {`);
      } else {
        lines.push(`  async ${methodName}(): Promise<${baseName}Response> {`);
      }
    } else {
      if (hasRequest) {
        lines.push(`  async ${methodName}(request) {`);
      } else {
        lines.push(`  async ${methodName}() {`);
      }
    }

    // Build path with params
    let pathExpr = `'${endpoint.path}'`;
    if (endpoint.request?.params) {
      for (const param of Object.keys(endpoint.request.params)) {
        pathExpr = pathExpr.replace(`:${param}`, `\${request.params.${param}}`);
      }
      pathExpr = '`' + pathExpr.slice(1, -1) + '`';
    }

    // Add query string
    if (endpoint.request?.query) {
      lines.push('    const query = new URLSearchParams();');
      lines.push('    if (request.query) {');
      lines.push('      Object.entries(request.query).forEach(([key, value]) => {');
      lines.push('        if (value !== undefined) query.append(key, String(value));');
      lines.push('      });');
      lines.push('    }');
      lines.push(`    const queryStr = query.toString() ? \`?\${query.toString()}\` : '';`);
      pathExpr = `${pathExpr} + queryStr`;
    }

    // Return fetch call
    if (endpoint.request?.body) {
      lines.push(`    return this.fetch('${endpoint.method}', ${pathExpr}, { body: request.body });`);
    } else {
      lines.push(`    return this.fetch('${endpoint.method}', ${pathExpr});`);
    }

    lines.push('  }');
    lines.push('');

    return lines;
  }

  /**
   * Generate events file
   */
  private generateEventsFile(contract: APIContract, clientName: string): GeneratedFile {
    const isTS = this.options.language === 'typescript';
    const ext = isTS ? '.ts' : '.js';
    const lines: string[] = [];

    lines.push('// Auto-generated event handlers');
    lines.push(`// Contract: ${contract.id} v${contract.version}`);
    lines.push('');

    if (isTS) {
      for (const event of contract.events) {
        const eventTypeName = this.toTypeName(event.name);
        lines.push(`import type { ${eventTypeName}Event } from './types';`);
      }
      lines.push('');
    }

    // Event topics enum
    lines.push(`export const ${clientName}Events = {`);
    for (const event of contract.events) {
      const constName = event.name.toUpperCase().replace(/\./g, '_');
      lines.push(`  ${constName}: '${event.topic}',`);
    }
    lines.push('} as const;');
    lines.push('');

    // Event handler types
    if (isTS) {
      for (const event of contract.events) {
        const eventTypeName = this.toTypeName(event.name);
        lines.push(`export type ${eventTypeName}Handler = (event: ${eventTypeName}Event) => void | Promise<void>;`);
      }
      lines.push('');
    }

    return {
      name: `${clientName.toLowerCase()}.events${ext}`,
      path: this.options.outputDir,
      content: lines.join('\n'),
      type: 'events',
    };
  }

  /**
   * Generate index file
   */
  private generateIndexFile(
    contract: APIContract,
    clientName: string,
    files: GeneratedFile[]
  ): GeneratedFile {
    const isTS = this.options.language === 'typescript';
    const ext = isTS ? '.ts' : '.js';
    const lines: string[] = [];

    lines.push('// Auto-generated SDK index');
    lines.push(`// Contract: ${contract.id} v${contract.version}`);
    lines.push(`// Generated: ${new Date().toISOString()}`);
    lines.push('');

    for (const file of files) {
      if (file.type !== 'index') {
        const moduleName = file.name.replace(/\.(ts|js)$/, '');
        lines.push(`export * from './${moduleName}';`);
      }
    }

    lines.push('');
    lines.push(`export const SDK_VERSION = '${contract.version}';`);
    lines.push(`export const CONTRACT_ID = '${contract.id}';`);
    lines.push('');

    return {
      name: `index${ext}`,
      path: this.options.outputDir,
      content: lines.join('\n'),
      type: 'index',
    };
  }

  /**
   * Write generated files to disk
   */
  private async writeFiles(files: GeneratedFile[], contractId: string): Promise<void> {
    const outputDir = path.join(this.options.outputDir, contractId);

    // Create output directory
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Write each file
    for (const file of files) {
      const filePath = path.join(outputDir, file.name);
      fs.writeFileSync(filePath, file.content, 'utf-8');
      file.path = filePath;
    }
  }

  /**
   * Convert schema to TypeScript type lines
   */
  private schemaToTypeLines(schema: Record<string, FieldSchema>, indent: number): string[] {
    const lines: string[] = [];
    const spaces = ' '.repeat(indent);

    for (const [name, field] of Object.entries(schema)) {
      const optional = field.required === false ? '?' : '';
      const tsType = this.schemaToTsType(field);
      const desc = field.description ? ` // ${field.description}` : '';
      lines.push(`${spaces}${name}${optional}: ${tsType};${desc}`);
    }

    return lines;
  }

  /**
   * Convert field schema to TypeScript type
   */
  private schemaToTsType(field: FieldSchema): string {
    if (field.enum) {
      return field.enum.map((v) => JSON.stringify(v)).join(' | ');
    }

    switch (field.type) {
      case 'string':
        return 'string';
      case 'number':
        return 'number';
      case 'boolean':
        return 'boolean';
      case 'array':
        if (field.items) {
          return `Array<${this.schemaToTsType(field.items)}>`;
        }
        return 'any[]';
      case 'object':
        if (field.properties) {
          const props = Object.entries(field.properties)
            .map(([k, v]) => {
              const opt = v.required === false ? '?' : '';
              return `${k}${opt}: ${this.schemaToTsType(v)}`;
            })
            .join('; ');
          return `{ ${props} }`;
        }
        return 'Record<string, any>';
      default:
        return 'any';
    }
  }

  /**
   * Convert path to method name
   */
  private toMethodName(path: string, method: string): string {
    const parts = path
      .split('/')
      .filter((p) => p && !p.startsWith(':'))
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1));

    const prefix = method.toLowerCase();
    return prefix + parts.join('');
  }

  /**
   * Convert path to type name
   */
  private toTypeName(path: string, method?: string): string {
    const parts = path
      .split(/[\/\.\-]/)
      .filter((p) => p && !p.startsWith(':'))
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1));

    if (method) {
      return method.charAt(0).toUpperCase() + method.slice(1).toLowerCase() + parts.join('');
    }
    return parts.join('');
  }

  /**
   * Convert provider name to client name
   */
  private toClientName(provider: string): string {
    return provider
      .split('-')
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
      .join('');
  }
}
