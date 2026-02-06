"""
WebSocket endpoint for real-time dashboard KPI updates.

Pushes live dashboard data to connected clients every 10 seconds.
Each connection is tenant-scoped via the X-Tenant-ID query parameter
or JWT token.
"""

import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Dict, Set

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from starlette.websockets import WebSocketState

from app.services.dashboard_service import DashboardService
from app.db.session import AsyncSessionLocal

logger = logging.getLogger(__name__)

router = APIRouter()

# Track active WebSocket connections per tenant
_active_connections: Dict[str, Set[WebSocket]] = {}


class ConnectionManager:
    """Manages WebSocket connections grouped by tenant."""

    def __init__(self):
        self.connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, tenant_id: str) -> None:
        await websocket.accept()
        if tenant_id not in self.connections:
            self.connections[tenant_id] = set()
        self.connections[tenant_id].add(websocket)
        logger.info(
            f"WebSocket connected: tenant={tenant_id} "
            f"total={sum(len(v) for v in self.connections.values())}"
        )

    def disconnect(self, websocket: WebSocket, tenant_id: str) -> None:
        if tenant_id in self.connections:
            self.connections[tenant_id].discard(websocket)
            if not self.connections[tenant_id]:
                del self.connections[tenant_id]
        logger.info(
            f"WebSocket disconnected: tenant={tenant_id} "
            f"total={sum(len(v) for v in self.connections.values())}"
        )

    async def broadcast_to_tenant(self, tenant_id: str, data: dict) -> None:
        """Send data to all connections for a tenant."""
        if tenant_id not in self.connections:
            return

        message = json.dumps(data)
        dead_connections = set()

        for ws in self.connections[tenant_id]:
            try:
                if ws.client_state == WebSocketState.CONNECTED:
                    await ws.send_text(message)
            except Exception:
                dead_connections.add(ws)

        # Clean up dead connections
        for ws in dead_connections:
            self.connections[tenant_id].discard(ws)

    @property
    def active_count(self) -> int:
        return sum(len(v) for v in self.connections.values())

    @property
    def tenant_count(self) -> int:
        return len(self.connections)


manager = ConnectionManager()


@router.websocket("/ws/dashboard")
async def websocket_dashboard(
    websocket: WebSocket,
    tenant_id: str = Query("default", alias="tenantId"),
):
    """
    WebSocket endpoint for real-time dashboard updates.

    Connect with: ws://host/api/v1/ws/dashboard?tenantId=goldplay

    Pushes JSON messages every 10 seconds with:
    - KPI summary (revenue, players, registrations)
    - Real-time stats (online players, active sessions)
    - Timestamp

    Clients can send JSON messages with:
    - {"type": "ping"} -> responds with {"type": "pong"}
    - {"type": "subscribe", "widgets": ["revenue", "players"]} -> filter updates
    """
    await manager.connect(websocket, tenant_id)

    # Track which widgets this client wants (default: all)
    subscribed_widgets = {"revenue", "players", "games", "alerts", "kpis", "realtime"}

    try:
        # Start background push task
        push_task = asyncio.create_task(
            _push_updates(websocket, tenant_id, subscribed_widgets)
        )

        # Listen for client messages
        while True:
            try:
                raw = await websocket.receive_text()
                msg = json.loads(raw)

                if msg.get("type") == "ping":
                    await websocket.send_text(json.dumps({
                        "type": "pong",
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }))

                elif msg.get("type") == "subscribe":
                    widgets = msg.get("widgets")
                    if isinstance(widgets, list):
                        subscribed_widgets.clear()
                        subscribed_widgets.update(widgets)
                        await websocket.send_text(json.dumps({
                            "type": "subscribed",
                            "widgets": list(subscribed_widgets),
                        }))

            except (json.JSONDecodeError, KeyError):
                pass  # Ignore malformed messages

    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.error(f"WebSocket error: {e}", exc_info=True)
    finally:
        push_task.cancel()
        manager.disconnect(websocket, tenant_id)


async def _push_updates(
    websocket: WebSocket,
    tenant_id: str,
    subscribed_widgets: set,
) -> None:
    """Background task that pushes dashboard updates every 10 seconds."""
    while True:
        try:
            await asyncio.sleep(10)

            if websocket.client_state != WebSocketState.CONNECTED:
                break

            # Fetch fresh data from DB
            async with AsyncSessionLocal() as session:
                service = DashboardService(db=session)
                data = {}

                if "kpis" in subscribed_widgets or "revenue" in subscribed_widgets:
                    kpis = await service.get_kpi_summary(tenant_id)
                    data["kpis"] = kpis.get("kpis", {})

                if "realtime" in subscribed_widgets:
                    realtime = await service.get_real_time_stats(tenant_id)
                    data["realtime"] = realtime.get("realtime", {})

            payload = {
                "type": "dashboard_update",
                "tenantId": tenant_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "data": data,
            }

            await websocket.send_text(json.dumps(payload))

        except asyncio.CancelledError:
            break
        except Exception as e:
            logger.error(f"Push update error: {e}")
            await asyncio.sleep(5)  # Back off on error
