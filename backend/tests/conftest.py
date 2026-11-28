import os
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from sqlalchemy.engine import make_url
from fastapi.testclient import TestClient
from app.db import Base, get_db
from app.seed import seed
from app.main import app, requests_by_ip
from app.schemas import MedicineInput


@pytest.fixture
def db():
    url = os.environ.get("TEST_DATABASE_URL", "sqlite://")
    if url != "sqlite://" and not (make_url(url).database or "").endswith("_test"):
        raise RuntimeError("Refusing destructive test setup: TEST_DATABASE_URL database must end in _test.")
    engine = create_engine(
        url, **({"connect_args": {"check_same_thread": False}, "poolclass": StaticPool} if url == "sqlite://" else {})
    )
    if url == "sqlite://":

        @event.listens_for(engine, "connect")
        def enable_fk(conn, _):
            conn.execute("PRAGMA foreign_keys=ON")

    # TEST_DATABASE_URL must point to a disposable dedicated test database.
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        seed(session)
        yield session
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def client(db):
    requests_by_ip.clear()
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app, raise_server_exceptions=False) as client:
        yield client
    app.dependency_overrides.clear()


@pytest.fixture
def med():
    return MedicineInput(
        name="Manually entered label",
        ingredients=[{"name": "ibuprofen", "salt": "base", "strength": "400", "unit": "mg"}],
        form="tablet",
        route="oral",
        release="immediate",
        confirmed=True,
    )
