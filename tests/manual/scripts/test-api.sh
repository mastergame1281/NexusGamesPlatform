#!/bin/bash

# Set tokens
ADMIN_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhZG1pbi0wMDEiLCJ0ZW5hbnRJZCI6Im1tbWJldCIsInJvbGVzIjpbImFkbWluIiwib3BlcmF0b3IiXSwiaWF0IjoxNzY1OTk5OTQ4LCJleHAiOjE3NjYwMDM1NDh9.0GSMfazNiCqKFMMCrH4Bz4KM6guDJijv0PqXMo7tM2E"
PLAYER1_TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJwbGF5ZXItMDAxIiwidGVuYW50SWQiOiJtbW1iZXQiLCJyb2xlcyI6WyJwbGF5ZXIiXSwiaWF0IjoxNzY1OTk5OTQ4LCJleHAiOjE3NjYwMDM1NDh9.rqIMgSndWfzcANDAwLQdOPs57R_3FnC1sAqXzn53LBw"

BASE_URL="http://localhost:8004"

echo "========================================="
echo "TEST CASE 1: List All Bonuses"
echo "========================================="
curl -s -X GET "$BASE_URL" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" | python -m json.tool

echo ""
echo ""
