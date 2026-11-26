# backend/tests/test_app_flows.py
"""Web-app flows: cookie sessions, brand setup, questions, and free-mode answer import."""
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app
from app.services.visibility.analyzer import detect_list_rank, extract_urls

from conftest import ADMIN_PASSWORD


def _session_client() -> TestClient:
    """A fresh client (own cookie jar) logged in through the browser flow."""
    c = TestClient(app)
    r = c.post("/auth/session", json={"email": "admin@example.com", "password": ADMIN_PASSWORD})
    assert r.status_code == 204, r.text
    return c


CSRF = {"X-CSRF-Protection": "1"}


# --- Sessions --------------------------------------------------------------------

def test_session_cookie_is_httponly_and_works():
    c = TestClient(app)
    r = c.post("/auth/session", json={"email": "admin@example.com", "password": ADMIN_PASSWORD})
    cookie = r.headers["set-cookie"].lower()
    assert "bip_session=" in cookie and "httponly" in cookie and "samesite=lax" in cookie
    assert c.get("/auth/me").json()["email"] == "admin@example.com"


def test_session_wrong_password():
    r = TestClient(app).post("/auth/session", json={"email": "admin@example.com", "password": "nope"})
    assert r.status_code == 401
    assert "set-cookie" not in r.headers


def test_cookie_writes_need_csrf_header():
    c = _session_client()
    assert c.post("/brands/", json={"name": f"NoCsrf {uuid.uuid4().hex[:6]}"}).status_code == 403
    assert c.post("/brands/", json={"name": f"WithCsrf {uuid.uuid4().hex[:6]}"}, headers=CSRF).status_code == 201


def test_logout_clears_cookie():
    c = _session_client()
    assert c.post("/auth/logout").status_code == 204
    assert c.get("/auth/me").status_code == 401


# --- Brands ----------------------------------------------------------------------

def test_brand_create_update_archive(client, admin_headers):
    name = f"Acme {uuid.uuid4().hex[:6]}"
    r = client.post("/brands/", json={"name": f"  {name} ", "website": "acme.example"}, headers=admin_headers)
    assert r.status_code == 201, r.text
    brand = r.json()
    assert brand["name"] == name and brand["website"] == "https://acme.example"

    assert client.post("/brands/", json={"name": name.upper()}, headers=admin_headers).status_code == 409
    assert client.post("/brands/", json={"name": "x", "website": "javascript:alert(1)"}, headers=admin_headers).status_code == 422

    r = client.patch(f"/brands/{brand['id']}", json={"industry": "Tools"}, headers=admin_headers)
    assert r.json()["industry"] == "Tools" and r.json()["name"] == name

    assert client.delete(f"/brands/{brand['id']}", headers=admin_headers).status_code == 204
    assert brand["id"] not in [b["id"] for b in client.get("/brands/", headers=admin_headers).json()]


# --- Free mode -------------------------------------------------------------------

def test_list_rank_ignores_nested_bullets():
    text = (
        "Options:\n"
        "1. **Orbitly** - cheap\n"
        "   - free tier\n"
        "   - Kestrel integration\n"  # nested: must not count, and doesn't make Orbitly the brand
        "2. Brightdesk\n"
        "3. Kestrel CRM - EU hosting\n"
    )
    assert detect_list_rank(text, ["Kestrel CRM"]) == 3
    assert detect_list_rank("Kestrel CRM is great.", ["Kestrel CRM"]) is None
    assert detect_list_rank("- Kestrel\n- Other", ["Kestrel"]) == 1


def test_extract_urls():
    text = "See https://a.example/x, and (https://b.example/y). Again https://a.example/x."
    assert extract_urls(text) == ["https://a.example/x", "https://b.example/y"]
    assert extract_urls("Source: **https://r.example/crm**, _https://s.example_") == [
        "https://r.example/crm", "https://s.example"]


def test_list_rank_counts_each_list_separately():
    text = 'Consider:\n- Price\n- Support\n\nTop picks:\n1. Orbitly\n2. Kestrel\n'
    assert detect_list_rank(text, ['Kestrel']) == 2
    # bullets then a numbered list without a heading in between
    assert detect_list_rank('- price\n- support\n1. Orbitly\n2. Kestrel', ['Kestrel']) == 2
    # one loose list (blank lines and indented detail between items) stays one list
    loose = '1. Orbitly\n\n   Cheap and simple.\n\n2. Brightdesk\n\n3. Kestrel\n'
    assert detect_list_rank(loose, ['Kestrel']) == 3


def _brand_with_question(client, headers):
    brand = client.post("/brands/", json={"name": f"Kestrel {uuid.uuid4().hex[:6]}"}, headers=headers).json()
    base = f"/visibility/brands/{brand['id']}"
    client.put(f"{base}/config", json={"aliases": ["KCRM"], "competitors": ["Orbitly", "Brightdesk"]}, headers=headers)
    q = client.post(f"{base}/prompts", json={"text": "Best CRM for small teams?"}, headers=headers).json()
    return brand, base, q


def test_import_answers_and_summary(client, admin_headers):
    brand, base, q = _brand_with_question(client, admin_headers)
    answers = [
        {"provider": "ChatGPT", "text": f"Good picks:\n1. Orbitly\n2. {brand['name']}\n3. Brightdesk\nhttps://review.example/crm"},
        {"provider": "gemini", "text": "I would look at Brightdesk or Orbitly for a small team."},
    ]
    r = client.post(f"{base}/import", json={"prompt_id": q["id"], "answers": answers}, headers=admin_headers)
    assert r.status_code == 201, r.text
    first, second = r.json()
    assert first["provider"] == "chatgpt" and first["brand_mentioned"] and first["list_rank"] == 2
    assert first["competitors_mentioned"] == ["Orbitly", "Brightdesk"] and first["sources"] == 1
    assert not second["brand_mentioned"] and second["list_rank"] is None

    s = client.get(f"{base}/summary", headers=admin_headers).json()
    assert s["mention_rate"] == 0.5
    assert s["recommendation_rate"] is None  # no judge verdicts for pasted answers
    assert s["sentiment"] == {}
    assert s["avg_list_rank"] == 2

    runs = client.get(f"{base}/runs?prompt_id={q['id']}", headers=admin_headers).json()
    assert {r["model"] for r in runs} == {"manual"}

    # Delete a mistaken import
    assert client.delete(f"{base}/runs/{first['id']}", headers=admin_headers).status_code == 204
    assert len(client.get(f"{base}/runs", headers=admin_headers).json()) == 1


def test_import_validation(client, admin_headers):
    brand, base, q = _brand_with_question(client, admin_headers)
    ok = {"provider": "claude", "text": "A long enough answer about CRMs."}
    future = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    cases = [
        {"prompt_id": q["id"], "answers": []},
        {"prompt_id": q["id"], "answers": [{**ok, "text": "short"}]},
        {"prompt_id": q["id"], "answers": [{**ok, "provider": "<script>"}]},
        {"prompt_id": q["id"], "answers": [ok], "asked_at": future},
    ]
    for body in cases:
        assert client.post(f"{base}/import", json=body, headers=admin_headers).status_code == 422, body
    assert client.post(f"{base}/import", json={"prompt_id": "missing", "answers": [ok]},
                       headers=admin_headers).status_code == 404

    # Backdated import lands on that date; only http(s) sources are kept
    past = (datetime.now(timezone.utc) - timedelta(days=10)).isoformat()
    body = {"prompt_id": q["id"], "asked_at": past,
            "answers": [{**ok, "sources": ["https://ok.example", "javascript:alert(1)"]}]}
    assert client.post(f"{base}/import", json=body, headers=admin_headers).status_code == 201
    run = client.get(f"{base}/runs", headers=admin_headers).json()[0]
    assert run["sources"] == [{"url": "https://ok.example", "title": "ok.example"}]
    assert run["created_at"].startswith(past[:10])


def test_question_edit_and_restore(client, admin_headers):
    brand, base, q = _brand_with_question(client, admin_headers)
    url = f"{base}/prompts/{q['id']}"
    assert client.patch(url, json={"text": "Best CRM for tiny teams?"}, headers=admin_headers).json()["text"] == "Best CRM for tiny teams?"
    assert client.delete(url, headers=admin_headers).status_code == 204
    assert client.patch(url, json={"is_active": True}, headers=admin_headers).json()["is_active"] is True
    assert client.patch(url, json={"text": "no"}, headers=admin_headers).status_code == 422


def test_rewording_a_question_with_answers_starts_a_new_one(client, admin_headers):
    brand, base, q = _brand_with_question(client, admin_headers)
    body = {"prompt_id": q["id"], "answers": [{"provider": "claude", "text": "A long enough answer about CRMs."}]}
    assert client.post(f"{base}/import", json=body, headers=admin_headers).status_code == 201
    url = f"{base}/prompts/{q['id']}"

    # Typo fix: same question, history kept
    fixed = client.patch(url, json={"text": "Best CRM for small teams ?"}, headers=admin_headers).json()
    assert fixed["id"] == q["id"]

    # Real rewording: new question; the old one (with its answers) is removed, not relabelled
    new = client.patch(url, json={"text": "Which CRM suits a large enterprise?"}, headers=admin_headers).json()
    assert new["id"] != q["id"] and new["is_active"]
    prompts = {p["id"]: p for p in client.get(f"{base}/prompts", headers=admin_headers).json()}
    assert prompts[q["id"]]["text"] == "Best CRM for small teams ?"
    assert not prompts[q["id"]]["is_active"]
    assert client.get(f"{base}/runs?prompt_id={new['id']}", headers=admin_headers).json() == []


def test_archived_brand_is_read_only_and_not_run(client, admin_headers):
    import asyncio
    from app.services.visibility import runner

    brand, base, q = _brand_with_question(client, admin_headers)
    assert client.delete(f"/brands/{brand['id']}", headers=admin_headers).status_code == 204
    body = {"prompt_id": q["id"], "answers": [{"provider": "claude", "text": "A long enough answer about CRMs."}]}
    assert client.post(f"{base}/import", json=body, headers=admin_headers).status_code == 404
    assert client.post(f"{base}/prompts", json={"text": "Another question here?"}, headers=admin_headers).status_code == 404
    assert client.get(f"{base}/summary", headers=admin_headers).status_code == 404

    asked = []

    async def fake_run_brand(brand_id, *a, **kw):
        asked.append(brand_id)
        return 0
    original = runner.run_brand
    runner.run_brand = fake_run_brand
    try:
        asyncio.run(runner.run_all_brands())
    finally:
        runner.run_brand = original
    assert brand["id"] not in asked


def test_viewer_cannot_import(client, admin_headers):
    email = f"viewer-{uuid.uuid4().hex[:6]}@example.com"
    client.post("/auth/users", json={"email": email, "password": "viewer-password-123", "role": "viewer"},
                headers=admin_headers)
    token = client.post("/auth/token", data={"username": email, "password": "viewer-password-123"}).json()["access_token"]
    viewer = {"Authorization": f"Bearer {token}"}
    brand, base, q = _brand_with_question(client, admin_headers)
    body = {"prompt_id": q["id"], "answers": [{"provider": "claude", "text": "A long enough answer about CRMs."}]}
    assert client.post(f"{base}/import", json=body, headers=viewer).status_code == 403
    assert client.post("/brands/", json={"name": "Nope"}, headers=viewer).status_code == 403
