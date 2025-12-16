# Test Fixtures Directory

This directory contains test files and mock data for E2E testing.

## KYC Document Test Files

For E2E tests to work properly, you need to add the following test image/document files:

### Required Files:

1. **test-id-card.jpg** - Valid ID card image (passport/driver's license)
   - Format: JPG/PNG
   - Size: < 5MB
   - Resolution: Minimum 1000x600px
   - Clear, readable text

2. **test-utility-bill.pdf** - Valid proof of address document
   - Format: PDF
   - Size: < 5MB
   - Must show: Name, Address, Date (within last 3 months)

3. **test-invalid-id.jpg** - Invalid/blurry ID card (for rejection testing)
   - Format: JPG
   - Intentionally blurry or partially obscured

4. **test-id-card-valid.jpg** - Alternative valid ID card (for resubmission testing)
   - Format: JPG
   - Different from test-id-card.jpg

## Creating Test Documents

You can create test documents using:

1. **Online Tools:**
   - Use placeholder image generators
   - Example: https://placeholder.com/

2. **Mock Document Generators:**
   - Create realistic-looking test documents
   - Ensure they are clearly marked as "TEST" or "SAMPLE"

3. **Sample Data:**
   - Use publicly available sample documents
   - Ensure compliance with data protection regulations

## Security Note

**IMPORTANT:** Never use real personal documents or sensitive information in test files. All test documents should be clearly marked as test data and contain only fictional information.

## File Structure

```
tests/fixtures/
├── README.md (this file)
├── test-id-card.jpg
├── test-utility-bill.pdf
├── test-invalid-id.jpg
└── test-id-card-valid.jpg
```

## Usage in Tests

Tests reference these files using relative paths:

```typescript
await kycPage.uploadDocument('ID', 'tests/fixtures/test-id-card.jpg');
await kycPage.uploadDocument('PROOF_OF_ADDRESS', 'tests/fixtures/test-utility-bill.pdf');
```

## Placeholder Files

If you don't have actual test documents yet, you can create placeholder files:

```bash
# Create placeholder images (requires ImageMagick)
convert -size 1200x800 xc:white -pointsize 72 -draw "text 400,400 'TEST ID CARD'" test-id-card.jpg

# Or use echo for PDFs (basic)
echo "TEST UTILITY BILL - Sample Document" > test-utility-bill.pdf
```
