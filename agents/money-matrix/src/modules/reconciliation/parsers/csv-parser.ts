import { BaseParser, ParseResult, ParsedRecord, ParserConfig } from './base-parser';
import Decimal from 'decimal.js';

export class CsvParser extends BaseParser {
  constructor(config: ParserConfig = {}) {
    super({
      delimiter: ',',
      ...config,
    });
  }

  async parse(content: string | Buffer): Promise<ParseResult> {
    const text = content instanceof Buffer ? content.toString('utf-8') : content as string;
    const lines = text.split(/\r?\n/).filter((line: string) => line.trim());

    const records: ParsedRecord[] = [];
    const errors: ParseResult['errors'] = [];
    const warnings: ParseResult['warnings'] = [];
    let totalAmount = new Decimal(0);
    let currency = '';

    if (lines.length === 0) {
      return {
        records: [],
        totalRecords: 0,
        totalAmount: '0',
        currency: '',
        errors: [{ row: 0, error: 'Empty file' }],
        warnings: [],
        metadata: {},
      };
    }

    // Parse header
    const headerRow = this.config.headerRow || 0;
    const headers = this.parseLine(lines[headerRow]);

    // Parse data rows
    const startRow = (this.config.headerRow || 0) + 1 + (this.config.skipRows || 0);

    for (let i = startRow; i < lines.length; i++) {
      try {
        const values = this.parseLine(lines[i]);

        if (values.length === 0 || values.every(v => !v.trim())) {
          continue; // Skip empty rows
        }

        const row: Record<string, any> = {};
        headers.forEach((header, index) => {
          row[header.trim()] = values[index]?.trim() || '';
        });

        const reference = this.getFieldValue(row, 'reference');
        const amount = this.getFieldValue(row, 'amount');
        const rowCurrency = this.getFieldValue(row, 'currency');
        const status = this.getFieldValue(row, 'status');
        const date = this.getFieldValue(row, 'date');
        const type = this.getFieldValue(row, 'type');

        if (!reference) {
          errors.push({ row: i + 1, error: 'Missing reference', rawData: lines[i] });
          continue;
        }

        if (!amount) {
          errors.push({ row: i + 1, error: 'Missing amount', rawData: lines[i] });
          continue;
        }

        let parsedAmount: string;
        try {
          parsedAmount = this.normalizeAmount(amount);
        } catch (e) {
          errors.push({ row: i + 1, error: `Invalid amount: ${amount}`, rawData: lines[i] });
          continue;
        }

        let parsedDate: Date;
        try {
          parsedDate = this.parseDate(date, this.config.dateFormat);
        } catch (e) {
          warnings.push({ row: i + 1, warning: `Unable to parse date: ${date}, using current date` });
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
        errors.push({ row: i + 1, error: (e as Error).message, rawData: lines[i] });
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
        headers,
        totalRows: lines.length,
        parsedRows: records.length,
        skippedRows: lines.length - records.length - headerRow - 1,
      },
    };
  }

  private parseLine(line: string): string[] {
    const delimiter = this.config.delimiter || ',';
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === delimiter && !inQuotes) {
        result.push(current);
        current = '';
      } else {
        current += char;
      }
    }

    result.push(current);
    return result;
  }
}
