import { BaseParser, ParseResult, ParsedRecord, ParserConfig } from './base-parser';
import Decimal from 'decimal.js';

export interface JsonParserConfig extends ParserConfig {
  recordsPath?: string; // JSON path to records array, e.g., "data.transactions"
  totalAmountPath?: string;
  currencyPath?: string;
}

export class JsonParser extends BaseParser {
  protected config: JsonParserConfig;

  constructor(config: JsonParserConfig = {}) {
    super(config);
    this.config = {
      recordsPath: 'transactions',
      ...config,
    };
  }

  async parse(content: string | Buffer): Promise<ParseResult> {
    const text = content instanceof Buffer ? content.toString('utf-8') : content as string;

    const records: ParsedRecord[] = [];
    const errors: ParseResult['errors'] = [];
    const warnings: ParseResult['warnings'] = [];
    let totalAmount = new Decimal(0);
    let currency = '';

    let data: any;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return {
        records: [],
        totalRecords: 0,
        totalAmount: '0',
        currency: '',
        errors: [{ row: 0, error: `Invalid JSON: ${(e as Error).message}` }],
        warnings: [],
        metadata: {},
      };
    }

    // Get records array from path
    const recordsArray = this.getValueByPath(data, this.config.recordsPath || 'transactions');

    if (!Array.isArray(recordsArray)) {
      return {
        records: [],
        totalRecords: 0,
        totalAmount: '0',
        currency: '',
        errors: [{ row: 0, error: `Records not found at path: ${this.config.recordsPath}` }],
        warnings: [],
        metadata: { rawData: data },
      };
    }

    // Get currency from root if available
    if (this.config.currencyPath) {
      currency = this.getValueByPath(data, this.config.currencyPath) || '';
    }

    // Parse each record
    for (let i = 0; i < recordsArray.length; i++) {
      const row = recordsArray[i];

      try {
        const reference = this.getFieldValue(row, 'reference');
        const amount = this.getFieldValue(row, 'amount');
        const rowCurrency = this.getFieldValue(row, 'currency');
        const status = this.getFieldValue(row, 'status');
        const date = this.getFieldValue(row, 'date');
        const type = this.getFieldValue(row, 'type');

        if (!reference) {
          errors.push({ row: i + 1, error: 'Missing reference', rawData: JSON.stringify(row) });
          continue;
        }

        if (amount === undefined || amount === null) {
          errors.push({ row: i + 1, error: 'Missing amount', rawData: JSON.stringify(row) });
          continue;
        }

        let parsedAmount: string;
        try {
          parsedAmount = this.normalizeAmount(amount);
        } catch (e) {
          errors.push({ row: i + 1, error: `Invalid amount: ${amount}`, rawData: JSON.stringify(row) });
          continue;
        }

        let parsedDate: Date;
        try {
          parsedDate = this.parseDate(date, this.config.dateFormat);
        } catch (e) {
          warnings.push({ row: i + 1, warning: `Unable to parse date: ${date}` });
          parsedDate = new Date();
        }

        if (!currency && rowCurrency) {
          currency = rowCurrency;
        }

        totalAmount = totalAmount.plus(parsedAmount);

        records.push({
          externalReference: String(reference),
          amount: parsedAmount,
          currency: rowCurrency || currency || 'USD',
          status: this.normalizeStatus(status || 'SUCCESS'),
          date: parsedDate,
          type: this.normalizeType(type || 'UNKNOWN'),
          rawData: row,
        });
      } catch (e) {
        errors.push({ row: i + 1, error: (e as Error).message, rawData: JSON.stringify(row) });
      }
    }

    // Override total amount if provided in data
    if (this.config.totalAmountPath) {
      const providedTotal = this.getValueByPath(data, this.config.totalAmountPath);
      if (providedTotal !== undefined) {
        // Store both for comparison
        const calculatedTotal = totalAmount.toString();
        totalAmount = new Decimal(providedTotal);

        if (!new Decimal(calculatedTotal).eq(totalAmount)) {
          warnings.push({
            row: 0,
            warning: `Total amount mismatch: calculated ${calculatedTotal}, provided ${totalAmount.toString()}`,
          });
        }
      }
    }

    return {
      records,
      totalRecords: records.length,
      totalAmount: totalAmount.toString(),
      currency: currency || 'USD',
      errors,
      warnings,
      metadata: {
        rawRecordCount: recordsArray.length,
        parsedRecordCount: records.length,
        rootKeys: Object.keys(data),
      },
    };
  }

  private getValueByPath(obj: any, path: string): any {
    if (!path) return obj;

    const parts = path.split('.');
    let current = obj;

    for (const part of parts) {
      if (current === null || current === undefined) {
        return undefined;
      }
      current = current[part];
    }

    return current;
  }
}
