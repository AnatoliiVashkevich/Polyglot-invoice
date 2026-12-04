"""auth.py - sign up, sign in and "who is calling?".

    1. Sign up: email + password -> a Supabase login (already confirmed) + an empty businesses row.
    2. Sign in: Supabase Auth returns access_token (~1 hour) + refresh_token (gets a new access token).
    3. The app sends the access token with every request:  Authorization: Bearer <token>
    4. current_user() turns it into the user id. Every protected route asks:  uid: str = Depends(current_user)
Sign in with Apple comes in build step 10 (it needs a development build).
By invitation (owner, 2026-11-30): when INVITED_EMAILS is set (server/.env or the host's settings, comma-separated),
only those emails can sign up, sign in or use the app (also logins made with Google). Empty = open to everyone.
Email check (EMAIL_CHECK=on, needs the email sender set up in Supabase): sign-up sends "confirm your email" and the
login works only after the link. Forgot password: a letter with a link to the web page /new-password.
Google: /api/auth/google sends the browser to Google (through Supabase); it comes back to /auth-callback with the login.
WEB_URL = the web version's address (the links in the letters open it).
"""
import logging
import os
import time
from urllib.parse import quote

from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from supabase import ClientOptions, create_client

import database as db

log = logging.getLogger("polyglot")
router = APIRouter(prefix="/api")
MIN_PASSWORD = 8

_cache: dict[str, tuple[float, str]] = {}   # token -> (valid until, user id): saves a round trip per request
CACHE_SECONDS = 300   # 5 min: one sign-in check per 5 minutes, not per minute (owner, 2026-12-03: "slow")


class Credentials(BaseModel):
    email: str = ""
    password: str = ""


class RefreshBody(BaseModel):
    refresh_token: str = ""


class EmailBody(BaseModel):
    email: str = ""


class NewPassword(BaseModel):
    access_token: str = ""
    password: str = ""


def email_check_on() -> bool:
    return os.getenv("EMAIL_CHECK", "").strip().lower() in ("1", "on", "true", "yes")


def web_url() -> str:
    return os.getenv("WEB_URL", "http://localhost:8082").strip().rstrip("/")


def web_origins() -> list[str]:
    """The web version's addresses allowed to come back from Google (the same list the browser rules use)."""
    return [o.strip().rstrip("/") for o in os.getenv("WEB_ORIGINS", "http://localhost:8081,http://localhost:8082").split(",") if o.strip()]


def _login_client():
    """A throw-away client for sign-in / refresh, so the shared client keeps its secret-key powers.
    implicit: the links in the letters come back with the login in the address (no saved code to match)."""
    return create_client(os.getenv("SUPABASE_URL", ""), os.getenv("SUPABASE_KEY", ""),
                         options=ClientOptions(auto_refresh_token=False, persist_session=False, flow_type="implicit"))


def _session(session) -> dict:
    return {"access_token": session.access_token, "refresh_token": session.refresh_token,
            "expires_at": session.expires_at}


def clean_email(email: str) -> str:
    email = (email or "").strip().lower()
    if "@" not in email or "." not in email.split("@")[-1] or " " in email:
        raise HTTPException(400, "Please enter a valid email address.")
    return email


NOT_INVITED = "This app is by invitation for now. Ask the owner to invite your email."


def invited(email: str) -> bool:
    """INVITED_EMAILS empty = everyone; otherwise only the emails in it (any case, spaces ignored)."""
    allowed = {e.strip().lower() for e in os.getenv("INVITED_EMAILS", "").split(",") if e.strip()}
    return not allowed or (email or "").strip().lower() in allowed


def check_password(password: str) -> str:
    if len(password or "") < MIN_PASSWORD:
        raise HTTPException(400, f"The password needs at least {MIN_PASSWORD} characters.")
    return password


def current_user(authorization: str | None = Header(None)) -> str:
    """Authorization header -> the user id. 401 = not signed in or the session expired."""
    token = (authorization or "").removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(401, "Please sign in.")
    hit = _cache.get(token)
    if hit and hit[0] > time.time():
        return hit[1]
    try:
        res = db.supabase.auth.get_user(token)
        user = res.user if res and res.user else None
    except Exception:
        user = None
    if not user:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    if not invited(getattr(user, "email", "") or ""):
        raise HTTPException(403, NOT_INVITED)
    user_id = user.id
    if len(_cache) > 1000:
        now = time.time()
        for k in [k for k, (until, _) in _cache.items() if until < now]:
            _cache.pop(k, None)
    _cache[token] = (time.time() + CACHE_SECONDS, user_id)
    return user_id


@router.post("/auth/signup")
def signup(body: Credentials):
    email, password = clean_email(body.email), check_password(body.password)
    if not invited(email):
        raise HTTPException(403, NOT_INVITED)
    if email_check_on():
        return _signup_with_letter(email, password)
    try:
        user_id = db.supabase.auth.admin.create_user(
            {"email": email, "password": password, "email_confirm": True}).user.id
    except Exception as e:
        if "already" in str(e).lower() or "registered" in str(e).lower():
            raise HTTPException(400, "An account with this email already exists. Please sign in.")
        log.warning("Could not create login for %s", email, exc_info=True)
        raise HTTPException(400, "Could not create the account. Please try again.")
    try:
        db.create_business(user_id, {"email": email})
    except Exception:
        log.exception("Signup failed after the login was created")
        db.supabase.auth.admin.delete_user(user_id)   # never leave a login without its business row
        raise HTTPException(500, "Could not create the account. Please try again.")
    return login(Credentials(email=email, password=password))


def _signup_with_letter(email: str, password: str) -> dict:
    """Sign-up that sends "confirm your email": {"confirm_email": True}; the login works after the link."""
    try:
        res = _login_client().auth.sign_up({"email": email, "password": password,
                                            "options": {"email_redirect_to": f"{web_url()}/auth-callback"}})
    except Exception:
        log.warning("Could not sign up %s", email, exc_info=True)
        raise HTTPException(400, "Could not create the account. Please try again.")
    user = res.user
    if not user or not getattr(user, "identities", None):   # Supabase's answer for an email already used
        raise HTTPException(400, "An account with this email already exists. Please sign in.")
    if not db.get_business(user.id):
        db.create_business(user.id, {"email": email})
    return _session(res.session) if res.session else {"confirm_email": True}


@router.post("/auth/login")
def login(body: Credentials):
    try:
        res = _login_client().auth.sign_in_with_password(
            {"email": (body.email or "").strip().lower(), "password": body.password or ""})
    except Exception as e:
        if "not confirmed" in str(e).lower():
            raise HTTPException(401, "Please confirm your email first: open the letter we sent and tap the link.")
        raise HTTPException(401, "Wrong email or password.")
    if not invited(res.user.email or ""):
        raise HTTPException(403, NOT_INVITED)
    if not db.get_business(res.user.id):   # e.g. a login made outside the app
        db.create_business(res.user.id, {"email": res.user.email or ""})
    return _session(res.session)


@router.post("/auth/refresh")
def refresh(body: RefreshBody):
    try:
        return _session(_login_client().auth.refresh_session(body.refresh_token).session)
    except Exception:
        raise HTTPException(401, "Your session has expired. Please sign in again.")


@router.post("/auth/forgot")
def forgot_password(body: EmailBody):
    """Forgot password: a letter with a link to /new-password. Always "sent", so nobody learns who has an account."""
    email = clean_email(body.email)
    if invited(email):
        try:
            _login_client().auth.reset_password_for_email(email, {"redirect_to": f"{web_url()}/new-password"})
        except Exception:
            log.warning("Could not send the password letter to %s", email, exc_info=True)
    return {"status": "sent"}


@router.post("/auth/new-password")
def new_password(body: NewPassword):
    """The page from the letter sets the new password (the letter's link holds a short login)."""
    password = check_password(body.password)
    try:
        res = db.supabase.auth.get_user(body.access_token)
        user = res.user if res and res.user else None
    except Exception:
        user = None
    if not user:
        raise HTTPException(400, "This link is old. Please ask for a new one.")
    db.supabase.auth.admin.update_user_by_id(user.id, {"password": password})
    return {"status": "changed"}


@router.get("/auth/google")
def google(back: str = ""):
    """Continue with Google: to Google (through Supabase), then back to the web version's /auth-callback."""
    back = back.strip().rstrip("/")
    if back not in web_origins():
        raise HTTPException(400, "Unknown address.")
    to = f"{os.getenv('SUPABASE_URL', '').rstrip('/')}/auth/v1/authorize?provider=google&redirect_to={quote(back + '/auth-callback', safe='')}"
    return RedirectResponse(to, status_code=302)


@router.delete("/account")
def delete_account(uid: str = Depends(current_user)):
    """Settings > Account > Delete account (App Store rule). The database removes all the user's rows (cascade)."""
    db.supabase.auth.admin.delete_user(uid)
    for k in [k for k, (_, u) in _cache.items() if u == uid]:
        _cache.pop(k, None)
    return {"status": "deleted"}
