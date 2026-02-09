"""
Tests for Analytics API endpoints.
"""
import pytest
from datetime import date
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from app.main import app


class TestHealthEndpoints:
    def setup_method(self):
        self.client = TestClient(app)

    def test_health_check(self):
        response = self.client.get("/api/v1/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert data["service"] == "analytics-platform"

    def test_readiness_check(self):
        response = self.client.get("/api/v1/ready")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ready"


class TestAnalyticsEndpoints:
    def setup_method(self):
        self.client = TestClient(app)

    def test_revenue_analytics_requires_auth(self):
        response = self.client.get(
            "/api/v1/analytics/revenue",
            params={"startDate": "2024-01-01", "endDate": "2024-01-31"}
        )
        assert response.status_code == 401

    def test_player_analytics_requires_auth(self):
        response = self.client.get(
            "/api/v1/analytics/players",
            params={"startDate": "2024-01-01", "endDate": "2024-01-31"}
        )
        assert response.status_code == 401

    def test_game_analytics_requires_auth(self):
        response = self.client.get(
            "/api/v1/analytics/games",
            params={"startDate": "2024-01-01", "endDate": "2024-01-31"}
        )
        assert response.status_code == 401

    def test_bonus_analytics_requires_auth(self):
        response = self.client.get(
            "/api/v1/analytics/bonuses",
            params={"startDate": "2024-01-01", "endDate": "2024-01-31"}
        )
        assert response.status_code == 401


class TestDashboardEndpoints:
    def setup_method(self):
        self.client = TestClient(app)

    def test_dashboard_overview_requires_auth(self):
        response = self.client.get("/api/v1/analytics/dashboard/overview")
        assert response.status_code == 401

    def test_kpi_requires_auth(self):
        response = self.client.get("/api/v1/analytics/dashboard/kpi")
        assert response.status_code == 401

    def test_realtime_requires_auth(self):
        response = self.client.get("/api/v1/analytics/dashboard/realtime")
        assert response.status_code == 401


class TestReportEndpoints:
    def setup_method(self):
        self.client = TestClient(app)

    def test_report_templates_requires_auth(self):
        response = self.client.get("/api/v1/analytics/reports/templates")
        assert response.status_code == 401

    def test_list_reports_requires_auth(self):
        response = self.client.get("/api/v1/analytics/reports")
        assert response.status_code == 401


class TestSAREndpoints:
    def setup_method(self):
        self.client = TestClient(app)

    def test_list_sars_requires_auth(self):
        response = self.client.get("/api/v1/analytics/reports/sar")
        assert response.status_code == 401

    def test_create_sar_requires_auth(self):
        response = self.client.post(
            "/api/v1/analytics/reports/sar",
            json={
                "playerId": "player-123",
                "reason": "UNUSUAL_TRANSACTION_PATTERN",
                "reasonDetails": "Test reason",
                "narrative": "Test narrative"
            }
        )
        assert response.status_code == 401
