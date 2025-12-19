import { BaseParser, ParseResult, ParsedRecord, ParserConfig } from './base-parser';
import Decimal from 'decimal.js';

export interface XmlParserConfig extends ParserConfig {
  recordsTag?: string;
  recordTag?: string;
  referenceTag?: string;
  amountTag?: string;
  currencyTag?: string;
  statusTag?: string;
  dateTag?: string;
  typeTag?: string;
}

export class XmlParser extends BaseParser {
  protected config: XmlParserConfig;

  constructor(config: XmlParserConfig = {}) {
    super(config);
    this.config = {
      recordsTag: 'transactions',
      recordTag: 'transaction',
      referenceTag: 'reference',
      amountTag: 'amount',
      currencyTag: 'currency',
      statusTag: 'status',
      dateTag: 'date',
      typeTag: 'type',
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

    try {
      // Simple XML parsing without external dependencies
      const xmlRecords = this.extractRecords(text);

      for (let i = 0; i < xmlRecords.length; i++) {
        const record = xmlRecords[i];

        try {
          const reference = this.extractTagValue(record, this.config.referenceTag!);
          const amount = this.extractTagValue(record, this.config.amountTag!);
          const rowCurrency = this.extractTagValue(record, this.config.currencyTag!);
          const status = this.extractTagValue(record, this.config.statusTag!);
          const date = this.extractTagValue(record, this.config.dateTag!);
          const type = this.extractTagValue(record, this.config.typeTag!);

          if (!reference) {
            errors.push({ row: i + 1, error: 'Missing reference', rawData: record });
            continue;
          }

          if (!amount) {
            errors.push({ row: i + 1, error: 'Missing amount', rawData: record });
            continue;
          }

          let parsedAmount: string;
          try {
            parsedAmount = this.normalizeAmount(amount);
          } catch (e) {
            errors.push({ row: i + 1, error: `Invalid amount: ${amount}`, rawData: record });
            continue;
          }

          let parsedDate: Date;
          try {
            parsedDate = this.parseDate(date || '', this.config.dateFormat);
          } catch (e) {
            warnings.push({ row: i + 1, warning: `Unable to parse date: ${date}` });
            parsedDate = new Date();
          }

          if (!currency && rowCurrency) {
            currency = rowCurrency;
          }

          totalAmount = totalAmount.plus(parsedAmount);

          records.push({
            externalReference: reference,
            amount: parsedAmount,
            currency: rowCurrency || currency || 'USD',
            status: this.normalizeStatus(status || 'SUCCESS'),
            date: parsedDate,
            type: this.normalizeType(type || 'UNKNOWN'),
            rawData: this.xmlToObject(record),
          });
        } catch (e) {
          errors.push({ row: i + 1, error: (e as Error).message, rawData: record });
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
          rawRecordCount: xmlRecords.length,
          parsedRecordCount: records.length,
        },
      };
    } catch (e) {
      return {
        records: [],
        totalRecords: 0,
        totalAmount: '0',
        currency: '',
        errors: [{ row: 0, error: `XML parsing error: ${(e as Error).message}` }],
        warnings: [],
        metadata: {},
      };
    }
  }

  private extractRecords(xml: string): string[] {
    const recordTag = this.config.recordTag!;
    const regex = new RegExp(`<${recordTag}[^>]*>([\\s\\S]*?)<\\/${recordTag}>`, 'gi');
    const matches: string[] = [];
    let match;

    while ((match = regex.exec(xml)) !== null) {
      matches.push(match[0]);
    }

    return matches;
  }

  private extractTagValue(xml: string, tagName: string): string {
    // Try attribute first
    const attrRegex = new RegExp(`${tagName}=["']([^"']*)["']`, 'i');
    const attrMatch = xml.match(attrRegex);
    if (attrMatch) {
      return attrMatch[1];
    }

    // Try element
    const elementRegex = new RegExp(`<${tagName}[^>]*>([^<]*)<\\/${tagName}>`, 'i');
    const elementMatch = xml.match(elementRegex);
    if (elementMatch) {
      return elementMatch[1].trim();
    }

    // Try self-closing with value attribute
    const selfClosingRegex = new RegExp(`<${tagName}[^>]*value=["']([^"']*)["'][^>]*\\/>`, 'i');
    const selfClosingMatch = xml.match(selfClosingRegex);
    if (selfClosingMatch) {
      return selfClosingMatch[1];
    }

    return '';
  }

  private xmlToObject(xml: string): Record<string, any> {
    const obj: Record<string, any> = {};

    // Extract all tag values
    const tagRegex = /<(\w+)[^>]*>([^<]*)<\/\1>/gi;
    let match;

    while ((match = tagRegex.exec(xml)) !== null) {
      obj[match[1]] = match[2].trim();
    }

    // Extract attributes from the root element
    const attrRegex = /(\w+)=["']([^"']*)["']/gi;
    while ((match = attrRegex.exec(xml)) !== null) {
      if (!obj[match[1]]) {
        obj[match[1]] = match[2];
      }
    }

    return obj;
  }
}
