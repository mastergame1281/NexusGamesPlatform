"""Security utilities for JWT validation and authorization."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import Depends, Header, HTTPException, Request, status
from jose import JWTError, jwt
from pydantic import BaseModel

from app.config import settings
from app.core.exceptions import AuthenticationError, AuthorizationError


class TokenPayload(BaseModel):
    """JWT token payload model."""

    sub: str  # Subject (user ID)
    tenant_id: Optional[str] = None
    roles: List[str] = []
    permissions: List[str] = []
    exp: Optional[int] = None
    iat: Optional[int] = None
    jti: Optional[str] = None  # JWT ID for token tracking

    @property
    def user_id(self) -> str:
        """Alias for sub (subject)."""
        return self.sub

    def has_role(self, role: str) -> bool:
        """Check if the token has a specific role."""
        return role in self.roles

    def has_permission(self, permission: str) -> bool:
        """Check if the token has a specific permission."""
        return permission in self.permissions

    def has_any_role(self, roles: List[str]) -> bool:
        """Check if the token has any of the specified roles."""
        return any(role in self.roles for role in roles)

    def has_any_permission(self, permissions: List[str]) -> bool:
        """Check if the token has any of the specified permissions."""
        return any(perm in self.permissions for perm in permissions)


class CurrentUser(BaseModel):
    """Current authenticated user model."""

    id: str
    tenant_id: Optional[str] = None
    roles: List[str] = []
    permissions: List[str] = []

    def has_role(self, role: str) -> bool:
        """Check if user has a specific role."""
        return role in self.roles

    def has_permission(self, permission: str) -> bool:
        """Check if user has a specific permission."""
        return permission in self.permissions

    def is_admin(self) -> bool:
        """Check if user has admin role."""
        return "admin" in self.roles or "super_admin" in self.roles


def verify_token(token: str) -> TokenPayload:
    """
    Verify and decode a JWT token.

    Args:
        token: The JWT token string.

    Returns:
        TokenPayload containing the decoded token data.

    Raises:
        AuthenticationError: If the token is invalid or expired.
    """
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
        )

        # Check expiration
        exp = payload.get("exp")
        if exp:
            exp_datetime = datetime.fromtimestamp(exp, tz=timezone.utc)
            if datetime.now(timezone.utc) > exp_datetime:
                raise AuthenticationError("Token has expired")

        return TokenPayload(
            sub=payload.get("sub", ""),
            tenant_id=payload.get("tenant_id"),
            roles=payload.get("roles", []),
            permissions=payload.get("permissions", []),
            exp=exp,
            iat=payload.get("iat"),
            jti=payload.get("jti"),
        )

    except JWTError as e:
        raise AuthenticationError(f"Invalid token: {str(e)}")


def extract_token_from_header(authorization: Optional[str]) -> str:
    """
    Extract the token from the Authorization header.

    Args:
        authorization: The Authorization header value.

    Returns:
        The extracted token string.

    Raises:
        AuthenticationError: If the header is missing or malformed.
    """
    if not authorization:
        raise AuthenticationError("Authorization header missing")

    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise AuthenticationError("Invalid authorization header format")

    return parts[1]


async def get_current_user(
    request: Request,
    authorization: Optional[str] = Header(None, alias="Authorization"),
) -> CurrentUser:
    """
    Dependency to get the current authenticated user.

    Args:
        request: The FastAPI request object.
        authorization: The Authorization header.

    Returns:
        CurrentUser object with user information.

    Raises:
        HTTPException: If authentication fails.
    """
    try:
        token = extract_token_from_header(authorization)
        payload = verify_token(token)

        user = CurrentUser(
            id=payload.user_id,
            tenant_id=payload.tenant_id,
            roles=payload.roles,
            permissions=payload.permissions,
        )

        # Store user in request state for middleware access
        request.state.user = user
        request.state.user_id = user.id
        request.state.tenant_id = user.tenant_id

        return user

    except AuthenticationError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_optional_user(
    request: Request,
    authorization: Optional[str] = Header(None, alias="Authorization"),
) -> Optional[CurrentUser]:
    """
    Dependency to optionally get the current user (for public endpoints).

    Args:
        request: The FastAPI request object.
        authorization: The Authorization header.

    Returns:
        CurrentUser object if authenticated, None otherwise.
    """
    if not authorization:
        return None

    try:
        return await get_current_user(request, authorization)
    except HTTPException:
        return None


def require_roles(*roles: str):
    """
    Dependency factory to require specific roles.

    Args:
        *roles: The required roles (user must have at least one).

    Returns:
        A dependency function that validates the user's roles.
    """

    async def role_checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not user.has_any_role(list(roles)):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Required roles: {', '.join(roles)}",
            )
        return user

    return role_checker


def require_permissions(*permissions: str):
    """
    Dependency factory to require specific permissions.

    Args:
        *permissions: The required permissions (user must have at least one).

    Returns:
        A dependency function that validates the user's permissions.
    """

    async def permission_checker(
        user: CurrentUser = Depends(get_current_user),
    ) -> CurrentUser:
        if not user.has_any_permission(list(permissions)):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Required permissions: {', '.join(permissions)}",
            )
        return user

    return permission_checker


async def verify_internal_api_key(
    x_api_key: Optional[str] = Header(None, alias="X-API-Key"),
) -> bool:
    """
    Verify internal API key for service-to-service communication.

    Args:
        x_api_key: The API key from the X-API-Key header.

    Returns:
        True if the API key is valid.

    Raises:
        HTTPException: If the API key is invalid.
    """
    if not settings.INTERNAL_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal API key not configured",
        )

    if not x_api_key or x_api_key != settings.INTERNAL_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key",
        )

    return True
