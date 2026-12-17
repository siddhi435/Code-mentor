from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app import database, main


@pytest.fixture()
def client(tmp_path, monkeypatch) -> Iterator[TestClient]:
    """Give each test an isolated SQLite database and a predictable API config."""
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "reviews.sqlite3")
    database.initialize_database()
    monkeypatch.setattr(main.settings, "gemini_api_key", "")
    monkeypatch.setattr(main.settings, "gemini_model", "test-model")
    with TestClient(main.app) as test_client:
        yield test_client


def test_root_and_health_expose_service_status(client: TestClient) -> None:
    root = client.get("/")
    health = client.get("/api/health")

    assert root.status_code == 200
    assert root.json() == {
        "service": "Code Mentor API",
        "docs": "/docs",
        "health": "/api/health",
    }
    assert health.status_code == 200
    assert health.json() == {
        "status": "ok",
        "service": "code-mentor-api",
        "gemini_configured": False,
        "model": "test-model",
    }


def test_review_without_key_returns_labeled_demo_and_persists_it(client: TestClient) -> None:
    response = client.post(
        "/api/review",
        json={"code": "print('hello')", "language": "Python", "task": "Say hello"},
    )

    assert response.status_code == 200
    review = response.json()
    assert review["demo"] is True
    assert review["code"] == "print('hello')"
    assert review["language"] == "Python"
    assert review["task"] == "Say hello"
    assert review["findings"][0]["category"] == "Testing"
    assert review["id"]
    assert review["asked_at"]

    history = client.get("/api/reviews")
    assert history.status_code == 200
    assert len(history.json()) == 1
    assert history.json()[0]["id"] == review["id"]
    assert history.json()[0]["demo"] is True


def test_review_uses_live_generator_when_key_is_configured(client: TestClient, monkeypatch) -> None:
    async def fake_generate(request: main.ReviewRequest) -> main.ReviewContent:
        assert request.code == "x = 1"
        return main.ReviewContent(
            overview="A short review.",
            strengths=["The assignment is clear."],
            findings=[],
            next_step="Try an edge case.",
        )

    monkeypatch.setattr(main.settings, "gemini_api_key", "configured-for-test")
    monkeypatch.setattr(main, "_generate_review", fake_generate)

    response = client.post("/api/review", json={"code": "x = 1"})

    assert response.status_code == 200
    assert response.json()["demo"] is False
    assert response.json()["language"] == "Auto-detect"
    assert response.json()["findings"] == []


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"code": ""},
        {"code": "x" * 20001},
        {"code": "x", "language": "L" * 61},
        {"code": "x", "task": "T" * 2001},
    ],
)
def test_review_rejects_invalid_request_sizes(client: TestClient, payload: dict) -> None:
    response = client.post("/api/review", json=payload)

    assert response.status_code == 422


def test_review_returns_generator_errors_without_saving(client: TestClient, monkeypatch) -> None:
    async def failed_generate(_: main.ReviewRequest) -> main.ReviewContent:
        from fastapi import HTTPException

        raise HTTPException(status_code=503, detail="Gemini is temporarily overloaded (503). Wait briefly and try again.")

    monkeypatch.setattr(main.settings, "gemini_api_key", "configured-for-test")
    monkeypatch.setattr(main, "_generate_review", failed_generate)

    response = client.post("/api/review", json={"code": "x = 1"})

    assert response.status_code == 503
    assert response.json()["detail"].startswith("Gemini is temporarily overloaded")
    assert client.get("/api/reviews").json() == []
