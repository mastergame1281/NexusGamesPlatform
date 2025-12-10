export interface ParsedRecord {
  externalReference: string;
  amount: string;
  currency: string;
  status: string;
  date: Date;
  type: string;
  rawData: Record<string, any>;
}

export interface ParserConfig {
  delimiter?: string;
  dateFormat?: string;
  amountColumn?: string;
  referenceColumn?: string;
  statusColumn?: string;
  currencyColumn?: string;
  typeColumn?: string;
  dateColumn?: string;
  headerRow?: number;
  skipRows?: number;
  mapping?: Record<string, string>;
  statusMapping?: Record<string, string>;
  typeMapping?: Record<string, string>;
}

export interface ParseResult {
  records: ParsedRecord[];
  totalRecords: number;
  totalAmount: string;
  currency: string;
  errors: Array<{
    row: number;
    error: string;
    rawData?: string;
  }>;
  warnings: Array<{
    row: number;
    warning: string;
  }>;
  metadata: Record<string, any>;
}

export abstract class BaseParser {
  protected config: ParserConfig;

  constructor(config: ParserConfig = {}) {
    this.config = {
      headerRow: 0,
      skipRows: 0,
      ...config,
    };
  }

  abstract parse(content: string | Buffer): Promise<ParseResult>;

  protected normalizeAmount(value: string | number): string {
    if (typeof value === 'number') {
      return value.toFixed(8);
    }

    // Remove currency symbols, commas, spaces
    const cleaned = value
      .replace(/[^0-9.\-]/g, '')
      .trim();

    const num = parseFloat(cleaned);
    if (isNaN(num)) {
      throw new Error(`Invalid amount: ${value}`);
    }

    return num.toFixed(8);
  }

  protected parseDate(value: string, format?: string): Date {
    if (!value) {
      return new Date();
    }

    // Try ISO format first
    let date = new Date(value);
    if (!isNaN(date.getTime())) {
      return date;
    }

    // Try common formats
    const formats = [
      /^(\d{4})-(\d{2})-(\d{2})$/, // YYYY-MM-DD
      /^(\d{2})\/(\d{2})\/(\d{4})$/, // DD/MM/YYYY
      /^(\d{2})-(\d{2})-(\d{4})$/, // DD-MM-YYYY
      /^(\d{4})(\d{2})(\d{2})$/, // YYYYMMDD
    ];

    for (const regex of formats) {
      const match = value.match(regex);
      if (match) {
        if (regex === formats[0] || regex === formats[3]) {
          date = new Date(parseInt(match[1]), parseInt(match[2]) - 1, parseInt(match[3]));
        } else {
          date = new Date(parseInt(match[3]), parseInt(match[2]) - 1, parseInt(match[1]));
        }
        if (!isNaN(date.getTime())) {
          return date;
        }
      }
    }

    throw new Error(`Unable to parse date: ${value}`);
  }

  protected normalizeStatus(status: string): string {
    const statusLower = status.toLowerCase().trim();

    const mapping: Record<string, string> = {
      'success': 'SUCCESS',
      'successful': 'SUCCESS',
      'completed': 'SUCCESS',
      'approved': 'SUCCESS',
      'settled': 'SUCCESS',
      'pending': 'PENDING',
      'processing': 'PROCESSING',
      'in_progress': 'PROCESSING',
      'failed': 'FAILED',
      'failure': 'FAILED',
      'declined': 'FAILED',
      'rejected': 'FAILED',
      'cancelled': 'CANCELLED',
      'canceled': 'CANCELLED',
      'voided': 'CANCELLED',
      'refunded': 'REFUNDED',
      'reversed': 'REFUNDED',
      ...this.config.statusMapping,
    };

    return mapping[statusLower] || status.toUpperCase();
  }

  protected normalizeType(type: string): string {
    const typeLower = type.toLowerCase().trim();

    const mapping: Record<string, string> = {
      'deposit': 'DEPOSIT',
      'credit': 'DEPOSIT',
      'payment_in': 'DEPOSIT',
      'withdrawal': 'WITHDRAWAL',
      'payout': 'WITHDRAWAL',
      'debit': 'WITHDRAWAL',
      'payment_out': 'WITHDRAWAL',
      'refund': 'REFUND',
      'chargeback': 'CHARGEBACK',
      'transfer': 'TRANSFER',
      ...this.config.typeMapping,
    };

    return mapping[typeLower] || type.toUpperCase();
  }

  protected getFieldValue(row: Record<string, any>, fieldName: string): any {
    // Check if there's a custom mapping
    if (this.config.mapping && this.config.mapping[fieldName]) {
      return row[this.config.mapping[fieldName]];
    }

    // Try common field names
    const commonNames: Record<string, string[]> = {
      reference: ['reference', 'ref', 'id', 'transaction_id', 'transactionId', 'external_id', 'externalId'],
      amount: ['amount', 'value', 'sum', 'total', 'transaction_amount'],
      currency: ['currency', 'cur', 'ccy', 'currency_code'],
      status: ['status', 'state', 'transaction_status', 'result'],
      date: ['date', 'timestamp', 'created_at', 'createdAt', 'transaction_date', 'processedAt'],
      type: ['type', 'transaction_type', 'transactionType', 'kind'],
    };

    const possibleNames = commonNames[fieldName] || [fieldName];

    for (const name of possibleNames) {
      if (row[name] !== undefined) {
        return row[name];
      }
      // Try case-insensitive
      const lowerName = name.toLowerCase();
      for (const key of Object.keys(row)) {
        if (key.toLowerCase() === lowerName) {
          return row[key];
        }
      }
    }

    return undefined;
  }
}
