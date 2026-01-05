#!/usr/bin/env node
/**
 * Pay2Local Signature Verification Test Script
 *
 * Usage:
 *   node test-pay2local-signature.js <accessKey> [payload.json]
 *
 * Examples:
 *   node test-pay2local-signature.js YOUR_ACCESS_KEY
 *   node test-pay2local-signature.js YOUR_ACCESS_KEY callback-sample.json
 */

const crypto = require('crypto');
const fs = require('fs');

// Sample payload (can be overridden by file argument)
const samplePayload = {
  merchant_payment_id: "TXN_589267cd-72a2-4506-8597-e4d123aecf82",
  requested_amount: "100.0",
  currency: "BDT",
  request_type: "Deposit",
  bank_type: "Bkash",
  request_status: "Rejected",
  transaction_id: null,
  service_type: "p2c_api",
  timestamp: "2026-01-04 12:32:11",
  signature: "92855cd7abe447303659992a8802cdf5b79f9ab06ff6998c9834a86acc1c4dd0"
};

function buildSignatureData(payload, includeTransactionId) {
  const fields = [
    payload.merchant_payment_id || '',
    (payload.requested_amount || '').toString(),
    payload.currency || 'BDT',
    payload.request_type || '',
    payload.bank_type || '',
    payload.request_status || '',
  ];

  if (includeTransactionId) {
    fields.push(payload.transaction_id || '');
  }

  fields.push(payload.service_type || '');
  fields.push(payload.timestamp || '');

  return fields.join('');
}

function computeSignature(data, accessKey) {
  return crypto
    .createHmac('sha256', accessKey)
    .update(data)
    .digest('hex');
}

function verifySignature(payload, accessKey) {
  const receivedSignature = (payload.signature || '').toLowerCase();
  const requestStatus = (payload.request_status || '').toLowerCase();
  const isApproved = ['success', 'approved', 'completed'].includes(requestStatus);

  console.log('\n=== Pay2Local Signature Verification ===\n');
  console.log('Payload:');
  console.log(JSON.stringify(payload, null, 2));
  console.log('\n--- Verification Details ---');
  console.log(`Request Status: ${payload.request_status}`);
  console.log(`Is Approved: ${isApproved}`);
  console.log(`Received Signature: ${receivedSignature}`);

  // Try the expected format first based on request_status
  const formats = isApproved
    ? [
        { name: 'Approved (with transaction_id)', includesTxnId: true },
        { name: 'Rejected (without transaction_id)', includesTxnId: false },
      ]
    : [
        { name: 'Rejected (without transaction_id)', includesTxnId: false },
        { name: 'Approved (with transaction_id)', includesTxnId: true },
      ];

  let matched = false;

  for (const format of formats) {
    const data = buildSignatureData(payload, format.includesTxnId);
    const computed = computeSignature(data, accessKey);
    const isMatch = computed === receivedSignature;

    console.log(`\n--- Format: ${format.name} ---`);
    console.log(`Data String: "${data}"`);
    console.log(`Computed:    ${computed}`);
    console.log(`Match:       ${isMatch ? '✓ YES' : '✗ NO'}`);

    if (isMatch) {
      matched = true;
      console.log('\n=== SIGNATURE VALID ===');
      break;
    }
  }

  if (!matched) {
    console.log('\n=== SIGNATURE INVALID ===');
    console.log('Neither format matched the received signature.');
    console.log('\nPossible issues:');
    console.log('1. Wrong access key');
    console.log('2. Field values modified in transit');
    console.log('3. Different signature algorithm than expected');
  }

  return matched;
}

// Main
function main() {
  const args = process.argv.slice(2);

  if (args.length < 1) {
    console.log('Usage: node test-pay2local-signature.js <accessKey> [payload.json]');
    console.log('\nExample with inline payload:');
    console.log('  node test-pay2local-signature.js YOUR_ACCESS_KEY');
    console.log('\nExample with JSON file:');
    console.log('  node test-pay2local-signature.js YOUR_ACCESS_KEY callback.json');
    process.exit(1);
  }

  const accessKey = args[0];
  let payload = samplePayload;

  if (args[1]) {
    try {
      const fileContent = fs.readFileSync(args[1], 'utf8');
      payload = JSON.parse(fileContent);
      console.log(`Loaded payload from: ${args[1]}`);
    } catch (err) {
      console.error(`Error reading file: ${err.message}`);
      process.exit(1);
    }
  }

  const isValid = verifySignature(payload, accessKey);
  process.exit(isValid ? 0 : 1);
}

main();
