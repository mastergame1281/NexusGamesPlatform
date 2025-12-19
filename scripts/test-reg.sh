#!/bin/bash
UNIQUE_ID=$RANDOM$RANDOM
curl -X POST http://localhost:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d "{
    \"email\": \"player${UNIQUE_ID}@test.com\",
    \"username\": \"player${UNIQUE_ID}\",
    \"password\": \"Password123!\",
    \"currency\": \"USD\",
    \"firstName\": \"Test\",
    \"lastName\": \"Player\",
    \"dateOfBirth\": \"1990-01-01\",
    \"country\": \"US\",
    \"phone\": \"+1234567890\",
    \"locale\": \"en-US\",
    \"timezone\": \"America/New_York\"
  }"
