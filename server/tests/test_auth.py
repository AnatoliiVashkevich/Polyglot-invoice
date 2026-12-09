"""Sign up, sign in, refresh, "who is calling?", delete account — with a fake Supabase Auth (no network)."""
from types import SimpleNamespace as NS

import pytest
from fastapi.testclient import TestClient

import auth
import main
from tests.test_api import fake  # noqa: F401  (pytest fixture)

SESSION = NS(access_token="acc", refresh_token="ref", expires_at=123)


class FakeAdmin:
    def __init__(self):
        self.users, self.deleted, self.fail = {}, [], ""

    def create_user(self, data):
        if self.fail:
            raise RuntimeError(self.fail)
        if data["email"] in self.users:
            raise RuntimeError("A user with this email address has already been registered")
        uid = f"user{len(self.users) + 1}"
        self.users[data["email"]] = (uid, data["password"])
        return NS(user=NS(id=uid))

    def delete_user(self, uid):
        self.deleted.append(uid)


class FakeAuth:
    def __init__(self, admin):
        self.admin = admin

    def get_user(self, token):
        return NS(user=NS(id="user1")) if token == "good" else None

    def sign_in_with_password(self, creds):
        hit = self.admin.users.get(creds["email"])
        if not hit or hit[1] != creds["password"]:
            raise RuntimeError("Invalid login credentials")
        return NS(user=NS(id=hit[0], email=creds["email"]), session=SESSION)

    def refresh_session(self, token):
        if token != "ref":
            raise RuntimeError("expired")
        return NS(session=SESSION)


@pytest.fixture
def sb(fake, monkeypatch):
    admin = FakeAdmin()
    fake.supabase = NS(auth=FakeAuth(admin))
    monkeypatch.setattr(auth, "_login_client", lambda: NS(auth=FakeAuth(admin)))
    auth._cache.clear()
    main.app.dependency_overrides.clear()
    return admin


@pytest.fixture
def web(sb):
    return TestClient(main.app)


def test_signup_makes_the_login_and_the_business_row_then_signs_in(web, sb, fake):
    r = web.post("/api/auth/signup", json={"email": "  Ann@Example.com ", "password": "longenough"})
    assert r.status_code == 200 and r.json() == {"access_token": "acc", "refresh_token": "ref", "expires_at": 123}
    assert fake.businesses["user1"]["email"] == "ann@example.com"


def test_signup_twice_says_sign_in_instead(web):
    web.post("/api/auth/signup", json={"email": "a@b.co", "password": "longenough"})
    r = web.post("/api/auth/signup", json={"email": "a@b.co", "password": "longenough"})
    assert r.status_code == 400 and "already exists" in r.json()["detail"]


def test_signup_never_leaves_a_login_without_its_business(web, sb, fake, monkeypatch):
    monkeypatch.setattr(fake, "create_business", lambda *a: (_ for _ in ()).throw(RuntimeError("db down")))
    assert web.post("/api/auth/signup", json={"email": "a@b.co", "password": "longenough"}).status_code == 500
    assert sb.deleted == ["user1"]
    sb.fail = "network"
    assert web.post("/api/auth/signup", json={"email": "c@d.co", "password": "longenough"}).status_code == 400


def test_login_wrong_password_and_a_missing_business_row_is_made(web, sb, fake):
    sb.users["x@y.co"] = ("user9", "longenough")    # a login made outside the app
    assert web.post("/api/auth/login", json={"email": "x@y.co", "password": "nope"}).status_code == 401
    assert web.post("/api/auth/login", json={"email": "X@y.co", "password": "longenough"}).status_code == 200
    assert fake.businesses["user9"]["email"] == "x@y.co"


def test_refresh_gives_a_new_session_or_asks_to_sign_in(web):
    assert web.post("/api/auth/refresh", json={"refresh_token": "ref"}).json()["access_token"] == "acc"
    assert web.post("/api/auth/refresh", json={"refresh_token": "old"}).status_code == 401


def test_who_is_calling(web):
    assert web.get("/api/entries").status_code == 401                                         # no token
    assert web.get("/api/entries", headers={"Authorization": "Bearer bad"}).status_code == 401  # expired
    assert web.get("/api/entries", headers={"Authorization": "Bearer good"}).status_code == 200
    assert auth._cache["good"][1] == "user1"                                                 # remembered for 5 min
    assert web.get("/api/entries", headers={"Authorization": "Bearer good"}).status_code == 200


def test_delete_account(web, sb):
    r = web.delete("/api/account", headers={"Authorization": "Bearer good"})
    assert r.status_code == 200 and sb.deleted == ["user1"] and "good" not in auth._cache


# ---------- by invitation (owner, 2026-11-30) ----------
def test_without_a_list_everyone_can_sign_up(web, monkeypatch):
    monkeypatch.delenv("INVITED_EMAILS", raising=False)
    assert web.post("/api/auth/signup", json={"email": "new@x.co", "password": "longenough"}).status_code == 200


def test_with_a_list_only_invited_emails_get_in(web, sb, monkeypatch):
    monkeypatch.setenv("INVITED_EMAILS", " Owner@X.co , wife@x.co")
    r = web.post("/api/auth/signup", json={"email": "stranger@x.co", "password": "longenough"})
    assert r.status_code == 403 and "invitation" in r.json()["detail"]
    assert "stranger@x.co" not in sb.users  # no login is made
    assert web.post("/api/auth/signup", json={"email": "owner@x.co", "password": "longenough"}).status_code == 200
    # a login made before the list (or elsewhere) can't sign in either
    sb.users["old@x.co"] = ("user9", "longenough")
    assert web.post("/api/auth/login", json={"email": "old@x.co", "password": "longenough"}).status_code == 403


def test_a_token_of_someone_not_invited_is_refused(web, fake, monkeypatch):
    # e.g. a Google login made by a stranger: the login exists, the app still says no
    fake.supabase.auth.get_user = lambda token: NS(user=NS(id="user7", email="stranger@x.co"))
    monkeypatch.setenv("INVITED_EMAILS", "owner@x.co")
    r = web.get("/api/settings", headers={"Authorization": "Bearer t1"})
    assert r.status_code == 403
    monkeypatch.setenv("INVITED_EMAILS", "stranger@x.co")
    auth._cache.clear()
    assert web.get("/api/settings", headers={"Authorization": "Bearer t1"}).status_code != 403


# ---------- email check, forgot password, Google (owner, 2026-11-30) ----------
class LetterAuth(FakeAuth):
    """sign_up that sends "confirm your email" (no session until the link), and the password letter."""
    letters: list = []

    def sign_up(self, creds):
        if creds["email"] in self.admin.users:
            return NS(user=NS(id="x", identities=[]), session=None)  # Supabase hides that the email is used
        uid = f"user{len(self.admin.users) + 1}"
        self.admin.users[creds["email"]] = (uid, creds["password"])
        self.letters.append(("confirm", creds["email"], creds["options"]["email_redirect_to"]))
        return NS(user=NS(id=uid, identities=[{"id": 1}]), session=None)

    def reset_password_for_email(self, email, options):
        self.letters.append(("reset", email, options["redirect_to"]))


@pytest.fixture
def letters(sb, monkeypatch):
    LetterAuth.letters = []
    monkeypatch.setattr(auth, "_login_client", lambda: NS(auth=LetterAuth(sb)))
    monkeypatch.setenv("EMAIL_CHECK", "on")
    monkeypatch.setenv("WEB_URL", "https://app.example.com/")
    return LetterAuth.letters


def test_with_the_email_check_sign_up_sends_a_letter_and_no_login_yet(web, letters, fake):
    r = web.post("/api/auth/signup", json={"email": "ann@x.co", "password": "longenough"})
    assert r.status_code == 200 and r.json() == {"confirm_email": True}
    assert letters == [("confirm", "ann@x.co", "https://app.example.com/auth-callback")]  # the link signs in
    assert fake.businesses["user1"]["email"] == "ann@x.co"
    r = web.post("/api/auth/signup", json={"email": "ann@x.co", "password": "longenough"})
    assert r.status_code == 400 and "already exists" in r.json()["detail"]


def test_signing_in_before_confirming_says_so(web, sb, monkeypatch):
    def not_confirmed(creds):
        raise RuntimeError("Email not confirmed")
    monkeypatch.setattr(auth, "_login_client", lambda: NS(auth=NS(sign_in_with_password=not_confirmed)))
    r = web.post("/api/auth/login", json={"email": "ann@x.co", "password": "longenough"})
    assert r.status_code == 401 and "confirm your email" in r.json()["detail"]


def test_forgot_password_sends_the_letter_but_never_tells_who_has_an_account(web, letters, monkeypatch):
    assert web.post("/api/auth/forgot", json={"email": " Ann@X.co "}).json() == {"status": "sent"}
    assert letters == [("reset", "ann@x.co", "https://app.example.com/new-password")]
    monkeypatch.setenv("INVITED_EMAILS", "owner@x.co")
    assert web.post("/api/auth/forgot", json={"email": "stranger@x.co"}).json() == {"status": "sent"}
    assert len(letters) == 1  # not invited: no letter, the same answer
    assert web.post("/api/auth/forgot", json={"email": "bad"}).status_code == 400


def test_the_new_password_page_sets_the_password(web, sb, fake):
    changed = []
    sb.update_user_by_id = lambda uid, data: changed.append((uid, data["password"]))
    assert web.post("/api/auth/new-password", json={"access_token": "good", "password": "short"}).status_code == 400
    r = web.post("/api/auth/new-password", json={"access_token": "old", "password": "longenough"})
    assert r.status_code == 400 and "old" in r.json()["detail"]
    assert web.post("/api/auth/new-password", json={"access_token": "good", "password": "longenough"}).json() == {"status": "changed"}
    assert changed == [("user1", "longenough")]


def test_continue_with_google_goes_to_google_and_comes_back_only_to_our_site(web, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://proj.supabase.co")
    r = web.get("/api/auth/google", params={"back": "http://localhost:8082"}, follow_redirects=False)
    assert r.status_code == 302
    assert r.headers["location"] == ("https://proj.supabase.co/auth/v1/authorize?provider=google"
                                     "&redirect_to=http%3A%2F%2Flocalhost%3A8082%2Fauth-callback")
    assert web.get("/api/auth/google", params={"back": "https://evil.example"}, follow_redirects=False).status_code == 400
