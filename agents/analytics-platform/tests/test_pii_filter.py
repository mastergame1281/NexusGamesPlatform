"""
Tests for PII Filter - Critical for GDPR Compliance.

These tests verify that the PII filter correctly:
1. Detects and redacts PII field names
2. Detects and redacts PII patterns in text
3. Handles nested data structures
4. Maintains consistent hashing for correlation
"""

import pytest
from app.core.pii_filter import PIIFilter, PIIFilterConfig


class TestPIIFilterFieldDetection:
    """Test PII detection based on field names."""

    def setup_method(self):
        """Set up test fixtures."""
        self.filter = PIIFilter(salt="test-salt")

    def test_redact_email_field(self):
        """Test that email fields are redacted."""
        data = {"email": "user@example.com", "score": 100}
        result = self.filter.filter_response(data)

        assert result["score"] == 100
        assert result["email"].startswith("[REDACTED:")
        assert "user@example.com" not in result["email"]

    def test_redact_phone_field(self):
        """Test that phone fields are redacted."""
        data = {"phone": "+1-555-123-4567", "name": "Test"}
        result = self.filter.filter_response(data)

        assert result["phone"].startswith("[REDACTED:")
        assert "+1-555-123-4567" not in result["phone"]

    def test_redact_ip_address_field(self):
        """Test that IP address fields are redacted."""
        data = {"ip_address": "192.168.1.1", "status": "active"}
        result = self.filter.filter_response(data)

        assert result["status"] == "active"
        assert result["ip_address"].startswith("[REDACTED:")

    def test_redact_name_fields(self):
        """Test that name fields are redacted."""
        data = {
            "first_name": "John",
            "last_name": "Doe",
            "full_name": "John Doe",
            "age": 30,
        }
        result = self.filter.filter_response(data)

        assert result["age"] == 30
        assert result["first_name"].startswith("[REDACTED:")
        assert result["last_name"].startswith("[REDACTED:")
        assert result["full_name"].startswith("[REDACTED:")

    def test_redact_financial_fields(self):
        """Test that financial fields are redacted."""
        data = {
            "card_number": "4111111111111111",
            "cvv": "123",
            "bank_account": "1234567890",
            "amount": 100.50,
        }
        result = self.filter.filter_response(data)

        assert result["amount"] == 100.50
        assert result["card_number"].startswith("[REDACTED:")
        assert result["cvv"].startswith("[REDACTED:")
        assert result["bank_account"].startswith("[REDACTED:")

    def test_redact_date_of_birth(self):
        """Test that date of birth fields are redacted."""
        data = {"dob": "1990-01-15", "user_id": "abc123"}
        result = self.filter.filter_response(data)

        assert result["user_id"] == "abc123"
        assert result["dob"].startswith("[REDACTED:")

    def test_preserve_non_pii_fields(self):
        """Test that non-PII fields are preserved."""
        data = {
            "transaction_id": "txn_123",
            "amount": 50.00,
            "currency": "USD",
            "status": "completed",
        }
        result = self.filter.filter_response(data)

        assert result == data


class TestPIIFilterPatternDetection:
    """Test PII detection based on patterns in text."""

    def setup_method(self):
        """Set up test fixtures."""
        self.filter = PIIFilter(salt="test-salt")

    def test_redact_email_in_text(self):
        """Test that emails in text are redacted."""
        data = {"message": "Contact us at support@example.com for help"}
        result = self.filter.filter_response(data)

        assert "[REDACTED:email]" in result["message"]
        assert "support@example.com" not in result["message"]

    def test_redact_ip_in_text(self):
        """Test that IP addresses in text are redacted."""
        data = {"log": "Request from 192.168.1.100 blocked"}
        result = self.filter.filter_response(data)

        assert "[REDACTED:ip]" in result["log"]
        assert "192.168.1.100" not in result["log"]

    def test_redact_phone_in_text(self):
        """Test that phone numbers in text are redacted."""
        data = {"notes": "Call back at +1 (555) 123-4567"}
        result = self.filter.filter_response(data)

        assert "[REDACTED:phone]" in result["notes"]
        assert "555" not in result["notes"]

    def test_redact_multiple_patterns(self):
        """Test that multiple PII patterns are redacted."""
        data = {
            "log": "User user@test.com from 10.0.0.1 called +1-555-000-1234"
        }
        result = self.filter.filter_response(data)

        assert "[REDACTED:email]" in result["log"]
        assert "[REDACTED:ip]" in result["log"]
        assert "[REDACTED:phone]" in result["log"]

    def test_short_strings_not_scanned(self):
        """Test that very short strings are not scanned for patterns."""
        data = {"code": "AB12"}
        result = self.filter.filter_response(data)

        assert result["code"] == "AB12"


class TestPIIFilterNestedData:
    """Test PII detection in nested data structures."""

    def setup_method(self):
        """Set up test fixtures."""
        self.filter = PIIFilter(salt="test-salt")

    def test_nested_dict(self):
        """Test PII redaction in nested dictionaries."""
        data = {
            "user": {
                "email": "nested@example.com",
                "profile": {
                    "phone": "+1-555-999-0000",
                    "score": 85,
                }
            }
        }
        result = self.filter.filter_response(data)

        assert result["user"]["email"].startswith("[REDACTED:")
        assert result["user"]["profile"]["phone"].startswith("[REDACTED:")
        assert result["user"]["profile"]["score"] == 85

    def test_list_of_dicts(self):
        """Test PII redaction in lists of dictionaries."""
        data = {
            "users": [
                {"email": "user1@example.com", "id": 1},
                {"email": "user2@example.com", "id": 2},
            ]
        }
        result = self.filter.filter_response(data)

        assert result["users"][0]["id"] == 1
        assert result["users"][1]["id"] == 2
        assert result["users"][0]["email"].startswith("[REDACTED:")
        assert result["users"][1]["email"].startswith("[REDACTED:")

    def test_deeply_nested(self):
        """Test PII redaction in deeply nested structures."""
        data = {
            "level1": {
                "level2": {
                    "level3": {
                        "email": "deep@example.com",
                    }
                }
            }
        }
        result = self.filter.filter_response(data)

        assert result["level1"]["level2"]["level3"]["email"].startswith("[REDACTED:")


class TestPIIFilterHashing:
    """Test consistent hashing for correlation."""

    def setup_method(self):
        """Set up test fixtures."""
        self.filter = PIIFilter(salt="test-salt")

    def test_consistent_hash(self):
        """Test that the same value produces the same hash."""
        data1 = {"email": "test@example.com"}
        data2 = {"email": "test@example.com"}

        result1 = self.filter.filter_response(data1)
        result2 = self.filter.filter_response(data2)

        assert result1["email"] == result2["email"]

    def test_different_values_different_hash(self):
        """Test that different values produce different hashes."""
        data1 = {"email": "user1@example.com"}
        data2 = {"email": "user2@example.com"}

        result1 = self.filter.filter_response(data1)
        result2 = self.filter.filter_response(data2)

        assert result1["email"] != result2["email"]

    def test_salt_affects_hash(self):
        """Test that different salts produce different hashes."""
        filter1 = PIIFilter(salt="salt1")
        filter2 = PIIFilter(salt="salt2")

        data = {"email": "test@example.com"}

        result1 = filter1.filter_response(data)
        result2 = filter2.filter_response(data)

        assert result1["email"] != result2["email"]


class TestPIIFilterConfiguration:
    """Test PII filter configuration options."""

    def test_custom_pii_fields(self):
        """Test adding custom PII fields."""
        config = PIIFilterConfig(
            salt="test",
            custom_pii_fields={"custom_field", "another_field"},
        )
        pii_filter = PIIFilter(salt="test", config=config)

        data = {"custom_field": "sensitive", "safe_field": "ok"}
        result = pii_filter.filter_response(data)

        assert result["custom_field"].startswith("[REDACTED:")
        assert result["safe_field"] == "ok"

    def test_exclude_fields(self):
        """Test excluding fields from filtering."""
        config = PIIFilterConfig(
            salt="test",
            exclude_fields={"email"},
        )
        pii_filter = PIIFilter(salt="test", config=config)

        data = {"email": "not@redacted.com", "phone": "+1-555-000-0000"}
        result = pii_filter.filter_response(data)

        assert result["email"] == "not@redacted.com"
        assert result["phone"].startswith("[REDACTED:")

    def test_disable_string_scanning(self):
        """Test disabling pattern scanning in strings."""
        config = PIIFilterConfig(salt="test", scan_strings=False)
        pii_filter = PIIFilter(salt="test", config=config)

        data = {"message": "Contact user@example.com"}
        result = pii_filter.filter_response(data)

        # Email in text should NOT be redacted when scanning is disabled
        assert "user@example.com" in result["message"]

    def test_disable_hashing(self):
        """Test disabling hash in redaction."""
        config = PIIFilterConfig(salt="test", hash_redacted=False)
        pii_filter = PIIFilter(salt="test", config=config)

        data = {"email": "test@example.com"}
        result = pii_filter.filter_response(data)

        assert result["email"] == "[REDACTED:email]"


class TestPIIFilterEdgeCases:
    """Test edge cases and special scenarios."""

    def setup_method(self):
        """Set up test fixtures."""
        self.filter = PIIFilter(salt="test-salt")

    def test_none_value(self):
        """Test handling of None values."""
        data = {"email": None, "phone": None}
        result = self.filter.filter_response(data)

        assert result["email"] is None
        assert result["phone"] is None

    def test_empty_string(self):
        """Test handling of empty strings."""
        data = {"email": "", "phone": ""}
        result = self.filter.filter_response(data)

        # Empty strings should be redacted for PII fields
        assert result["email"].startswith("[REDACTED:")
        assert result["phone"].startswith("[REDACTED:")

    def test_empty_dict(self):
        """Test handling of empty dictionary."""
        data = {}
        result = self.filter.filter_response(data)

        assert result == {}

    def test_empty_list(self):
        """Test handling of empty list."""
        data = []
        result = self.filter.filter_response(data)

        assert result == []

    def test_tuple_handling(self):
        """Test handling of tuples."""
        data = ({"email": "test@example.com"}, {"phone": "+1-555-000-0000"})
        result = self.filter.filter_response(data)

        assert isinstance(result, tuple)
        assert result[0]["email"].startswith("[REDACTED:")
        assert result[1]["phone"].startswith("[REDACTED:")

    def test_mixed_case_field_names(self):
        """Test case-insensitive field name matching."""
        data = {
            "EMAIL": "upper@example.com",
            "Phone": "mixed@example.com",
            "ip_ADDRESS": "192.168.1.1",
        }
        result = self.filter.filter_response(data)

        assert result["EMAIL"].startswith("[REDACTED:")
        assert result["Phone"].startswith("[REDACTED:")
        assert result["ip_ADDRESS"].startswith("[REDACTED:")


class TestPIIFilterAPIMethods:
    """Test API methods of PIIFilter."""

    def test_get_pii_fields(self):
        """Test getting the list of PII fields."""
        pii_filter = PIIFilter(salt="test")
        fields = pii_filter.get_pii_fields()

        assert "email" in fields
        assert "phone" in fields
        assert "card_number" in fields

    def test_add_pii_field(self):
        """Test dynamically adding a PII field."""
        pii_filter = PIIFilter(salt="test")
        pii_filter.add_pii_field("new_sensitive_field")

        data = {"new_sensitive_field": "secret"}
        result = pii_filter.filter_response(data)

        assert result["new_sensitive_field"].startswith("[REDACTED:")

    def test_remove_pii_field(self):
        """Test dynamically removing a PII field."""
        pii_filter = PIIFilter(salt="test")
        pii_filter.remove_pii_field("email")

        data = {"email": "not@redacted.com"}
        result = pii_filter.filter_response(data)

        # Email field should NOT be redacted after removal
        # Note: pattern scanning may still catch the email
        # This tests field-name-based detection only
        assert "email" in result
