import { Injectable } from '@nestjs/common';
import { BaseParser, ParserConfig } from './base-parser';
import { CsvParser } from './csv-parser';
import { JsonParser, JsonParserConfig } from './json-parser';
import { XmlParser, XmlParserConfig } from './xml-parser';
import { FileFormat } from '../entities/reconciliation-batch.entity';

export interface ProviderParserConfig {
  providerId: string;
  format: FileFormat;
  config: ParserConfig | JsonParserConfig | XmlParserConfig;
}

@Injectable()
export class ParserFactory {
  private providerConfigs: Map<string, ProviderParserConfig> = new Map();

  constructor() {
    this.registerDefaultConfigs();
  }

  /**
   * Get parser for a specific file format
   */
  getParser(format: FileFormat, config?: ParserConfig): BaseParser {
    switch (format) {
      case FileFormat.CSV:
        return new CsvParser(config);
      case FileFormat.JSON:
        return new JsonParser(config as JsonParserConfig);
      case FileFormat.XML:
        return new XmlParser(config as XmlParserConfig);
      case FileFormat.EXCEL:
        // Excel would require additional handling, fall back to CSV
        return new CsvParser(config);
      case FileFormat.CUSTOM:
        // Custom format would need provider-specific logic
        return new CsvParser(config);
      default:
        return new CsvParser(config);
    }
  }

  /**
   * Get parser configured for a specific provider
   */
  getProviderParser(providerId: string): BaseParser | null {
    const providerConfig = this.providerConfigs.get(providerId);

    if (!providerConfig) {
      return null;
    }

    return this.getParser(providerConfig.format, providerConfig.config);
  }

  /**
   * Register a provider-specific parser configuration
   */
  registerProviderConfig(config: ProviderParserConfig): void {
    this.providerConfigs.set(config.providerId, config);
  }

  /**
   * Detect format from file content or extension
   */
  detectFormat(content: string | Buffer, filename?: string): FileFormat {
    const text: string = content instanceof Buffer ? content.toString('utf-8', 0, 1000) : (content as string).substring(0, 1000);

    // Check file extension first
    if (filename) {
      const ext = filename.toLowerCase().split('.').pop();
      switch (ext) {
        case 'csv':
          return FileFormat.CSV;
        case 'json':
          return FileFormat.JSON;
        case 'xml':
          return FileFormat.XML;
        case 'xlsx':
        case 'xls':
          return FileFormat.EXCEL;
      }
    }

    // Try to detect from content
    const trimmed = text.trim();

    // JSON detection
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const jsonContent = content instanceof Buffer ? content.toString('utf-8') : content as string;
        JSON.parse(jsonContent);
        return FileFormat.JSON;
      } catch {
        // Not valid JSON
      }
    }

    // XML detection
    if (trimmed.startsWith('<?xml') || trimmed.startsWith('<')) {
      return FileFormat.XML;
    }

    // Default to CSV
    return FileFormat.CSV;
  }

  /**
   * Register default provider configurations
   */
  private registerDefaultConfigs(): void {
    // Example: Stripe-like provider
    this.registerProviderConfig({
      providerId: 'stripe',
      format: FileFormat.JSON,
      config: {
        recordsPath: 'data',
        totalAmountPath: 'total_amount',
        mapping: {
          reference: 'id',
          amount: 'amount',
          currency: 'currency',
          status: 'status',
          date: 'created',
          type: 'type',
        },
      },
    });

    // Example: PayPal-like provider
    this.registerProviderConfig({
      providerId: 'paypal',
      format: FileFormat.CSV,
      config: {
        delimiter: ',',
        headerRow: 0,
        mapping: {
          reference: 'Transaction ID',
          amount: 'Gross',
          currency: 'Currency',
          status: 'Status',
          date: 'Date',
          type: 'Type',
        },
      },
    });

    // Example: Bank statement format
    this.registerProviderConfig({
      providerId: 'bank_transfer',
      format: FileFormat.CSV,
      config: {
        delimiter: ';',
        headerRow: 0,
        mapping: {
          reference: 'Reference Number',
          amount: 'Amount',
          currency: 'Currency',
          status: 'Status',
          date: 'Value Date',
          type: 'Transaction Type',
        },
        dateFormat: 'DD/MM/YYYY',
      },
    });

    // Example: XML-based provider
    this.registerProviderConfig({
      providerId: 'legacy_provider',
      format: FileFormat.XML,
      config: {
        recordsTag: 'TransactionList',
        recordTag: 'Transaction',
        referenceTag: 'TransactionId',
        amountTag: 'Amount',
        currencyTag: 'Currency',
        statusTag: 'Status',
        dateTag: 'ProcessedDate',
        typeTag: 'TransactionType',
      },
    });
  }

  /**
   * Get all registered provider configurations
   */
  getRegisteredProviders(): string[] {
    return Array.from(this.providerConfigs.keys());
  }
}
