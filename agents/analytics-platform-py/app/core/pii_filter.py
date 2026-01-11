"""
PII (Personally Identifiable Information) Filter for GDPR Compliance.

This module provides utilities to detect and redact PII from data before
it is returned in API responses or stored in analytics systems.

GDPR Requirements Addressed:
- Data Minimization (Article 5(1)(c))
- Purpose Limitation (Article 5(1)(b))
- Privacy by Design (Article 25)
"""

import re
import hashlib
from typing import Any, Dict, List, Optional, Set, Union
from dataclasses import dataclass, field


@dataclass
class PIIFilterConfig:
    """Configuration for PII filtering behavior."""

    # Whether to hash redacted values for correlation
    hash_redacted: bool = True

    # Salt for hashing (should be from environment)
    salt: str = ""

    # Additional custom PII field names to detect
    custom_pii_fields: Set[str] = field(default_factory=set)

    # Fields to explicitly exclude from filtering
    exclude_fields: Set[str] = field(default_factory=set)

    # Whether to scan string values for embedded PII patterns
    scan_strings: bool = True


class PIIFilter:
    """
    GDPR-compliant PII filter for analytics data.

    This class provides methods to detect and redact personally identifiable
    information from dictionaries, lists, and nested data structures.

    Features:
    - Field-name based detection (email, phone, etc.)
    - Pattern-based detection (emails, IPs, phone numbers in text)
    - Consistent hashing for correlation without revealing PII
    - Configurable behavior

    Example:
        >>> filter = PIIFilter(salt="my-secret-salt")
        >>> data = {"email": "user@example.com", "score": 100}
        >>> filtered = filter.filter_response(data)
        >>> print(filtered)
        {'email': '[REDACTED:a1b2c3d4]', 'score': 100}
    """

    # Standard PII field names (case-insensitive matching)
    PII_FIELDS: Set[str] = {
        # Direct identifiers
        "email",
        "email_address",
        "phone",
        "phone_number",
        "mobile",
        "telephone",
        "address",
        "street_address",
        "postal_address",
        "ip_address",
        "ip",
        "ipv4",
        "ipv6",
        # Names
        "first_name",
        "firstname",
        "last_name",
        "lastname",
        "full_name",
        "fullname",
        "name",
        "username",
        "user_name",
        "display_name",
        # Dates
        "date_of_birth",
        "dob",
        "birth_date",
        "birthdate",
        # Government IDs
        "ssn",
        "social_security_number",
        "national_id",
        "passport_number",
        "passport",
        "driver_license",
        "drivers_license",
        "tax_id",
        "tin",
        # Financial
        "bank_account",
        "account_number",
        "card_number",
        "credit_card",
        "debit_card",
        "cvv",
        "cvc",
        "pin",
        "iban",
        "swift",
        "routing_number",
        # Other sensitive
        "password",
        "secret",
        "token",
        "api_key",
        "private_key",
    }

    # Regex patterns for detecting PII in text
    EMAIL_PATTERN = re.compile(
        r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}",
        re.IGNORECASE,
    )

    IP_PATTERN = re.compile(
        r"\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}"
        r"(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b"
    )

    IPV6_PATTERN = re.compile(
        r"\b(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}\b|"
        r"\b(?:[0-9a-fA-F]{1,4}:){1,7}:\b|"
        r"\b(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}\b"
    )

    PHONE_PATTERN = re.compile(
        r"(?:\+?1[-.\s]?)?\(?[2-9]\d{2}\)?[-.\s]?\d{3}[-.\s]?\d{4}|"
        r"\+?[\d\s\-\(\)]{10,15}"
    )

    # Credit card patterns (basic detection)
    CREDIT_CARD_PATTERN = re.compile(
        r"\b(?:4[0-9]{12}(?:[0-9]{3})?|"  # Visa
        r"5[1-5][0-9]{14}|"  # Mastercard
        r"3[47][0-9]{13}|"  # Amex
        r"6(?:011|5[0-9]{2})[0-9]{12})\b"  # Discover
    )

    # SSN pattern (US)
    SSN_PATTERN = re.compile(r"\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b")

    def __init__(
        self,
        salt: str = "",
        config: Optional[PIIFilterConfig] = None,
    ):
        """
        Initialize the PII filter.

        Args:
            salt: Secret salt for consistent hashing of redacted values.
                  Should be loaded from environment variables.
            config: Optional configuration object for customization.
        """
        self.config = config or PIIFilterConfig(salt=salt)
        if salt:
            self.config.salt = salt

        # Build the complete set of PII fields
        self._pii_fields = self.PII_FIELDS | self.config.custom_pii_fields
        self._pii_fields -= self.config.exclude_fields

    def filter_response(self, data: Any) -> Any:
        """
        Filter PII from a response data structure.

        This method recursively traverses dictionaries and lists,
        redacting any PII fields or patterns found.

        Args:
            data: The data to filter. Can be dict, list, or primitive.

        Returns:
            The filtered data with PII redacted.
        """
        if isinstance(data, dict):
            return self._filter_dict(data)
        elif isinstance(data, list):
            return [self.filter_response(item) for item in data]
        elif isinstance(data, tuple):
            return tuple(self.filter_response(item) for item in data)
        return data

    def _filter_dict(self, data: Dict[str, Any]) -> Dict[str, Any]:
        """Filter PII from a dictionary."""
        result = {}
        for key, value in data.items():
            result[key] = self._filter_value(key, value)
        return result

    def _filter_value(self, key: str, value: Any) -> Any:
        """
        Filter a single value based on its key and content.

        Args:
            key: The field name/key.
            value: The value to potentially filter.

        Returns:
            The original value or a redacted version.
        """
        # Check if the key indicates PII
        if self._is_pii_field(key):
            return self._redact(value, field_type=key.lower())

        # Recursively filter nested structures
        if isinstance(value, dict):
            return self._filter_dict(value)
        elif isinstance(value, list):
            return [self.filter_response(item) for item in value]
        elif isinstance(value, tuple):
            return tuple(self.filter_response(item) for item in value)

        # Scan string values for embedded PII patterns
        if isinstance(value, str) and self.config.scan_strings:
            return self._scan_and_redact(value)

        return value

    def _is_pii_field(self, key: str) -> bool:
        """Check if a field name indicates PII."""
        return key.lower() in self._pii_fields

    def _redact(
        self,
        value: Any,
        field_type: str = "unknown",
    ) -> Optional[str]:
        """
        Redact a PII value.

        Args:
            value: The value to redact.
            field_type: The type of PII field for the redaction label.

        Returns:
            A redacted string or None if the input was None.
        """
        if value is None:
            return None

        if not self.config.hash_redacted:
            return f"[REDACTED:{field_type}]"

        # Create a consistent hash for correlation purposes
        hash_input = f"{value}{self.config.salt}".encode("utf-8")
        hash_value = hashlib.sha256(hash_input).hexdigest()[:8]
        return f"[REDACTED:{hash_value}]"

    def _scan_and_redact(self, text: str) -> str:
        """
        Scan a string for PII patterns and redact them.

        Args:
            text: The text to scan and redact.

        Returns:
            The text with PII patterns redacted.
        """
        if not text or len(text) < 5:
            return text

        # Redact emails
        text = self.EMAIL_PATTERN.sub("[REDACTED:email]", text)

        # Redact IP addresses
        text = self.IP_PATTERN.sub("[REDACTED:ip]", text)
        text = self.IPV6_PATTERN.sub("[REDACTED:ipv6]", text)

        # Redact phone numbers
        text = self.PHONE_PATTERN.sub("[REDACTED:phone]", text)

        # Redact credit card numbers
        text = self.CREDIT_CARD_PATTERN.sub("[REDACTED:card]", text)

        # Redact SSN
        text = self.SSN_PATTERN.sub("[REDACTED:ssn]", text)

        return text

    def get_pii_fields(self) -> Set[str]:
        """Get the current set of PII field names being filtered."""
        return self._pii_fields.copy()

    def add_pii_field(self, field_name: str) -> None:
        """Add a custom PII field name to filter."""
        self._pii_fields.add(field_name.lower())

    def remove_pii_field(self, field_name: str) -> None:
        """Remove a field name from PII filtering."""
        self._pii_fields.discard(field_name.lower())


# Default filter instance with empty salt (should be configured in production)
default_pii_filter = PIIFilter()


def get_pii_filter(salt: str) -> PIIFilter:
    """Get a PII filter instance with the specified salt."""
    return PIIFilter(salt=salt)
