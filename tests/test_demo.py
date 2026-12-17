"""The public demo (DEMO=1): visitors try scenes live, privately, within limits.
15 December 2026: "yes use live AI with limits"; no recorded runs."""
import asyncio
import json

import pytest
from aiohttp import WSMsgType

from app import main
from app.main import make_app
from tests.test_server import FakeTranslator, PASSWORD, add_sample, client, replay, sign_in  # noqa: F401 (client: fixture)


@pytest.fixture
async def demo(aiohttp_client, tmp_path, monkeypatch):
    monkeypatch.setenv("INSECURE_COOKIES", "1")
    monkeypatch.setenv("DEMO", "1")
    app = make_app(str(tmp_path), PASSWORD, speech=replay(), translator=FakeTranslator(), public="https://captions.example")
    client = await aiohttp_client(app)
    await sign_in(client)
    p = await add_sample(client)
    client.session.cookie_jar.clear()        # visitors are not signed in
    return client, p


async def new_try(client, pid):
    r = await client.post("/api/demo/rooms", json={"id": pid})
    assert r.status == 200
    return (await r.json())["room"]


async def closed_reason(ws):
    msg = await asyncio.wait_for(ws.receive(), 3)
    while msg.type not in (WSMsgType.CLOSE, WSMsgType.CLOSED, WSMsgType.CLOSING):
        msg = await asyncio.wait_for(ws.receive(), 3)
    return msg.extra or ""


async def test_no_demo_unless_switched_on(client):
    assert "Choisissez" in await (await client.get("/")).text()        # the guests' phone screen
    assert (await client.get("/api/demo/plays")).status == 404
    assert (await client.get("/d/anything")).status == 404
    assert (await client.post("/api/demo/rooms", json={"id": "x"})).status == 404


async def test_demo_front_page_and_scenes(demo):
    client, p = demo
    page = await (await client.get("/")).text()
    assert "Captions on phones, for live theatre" in page and "demo.js" in page
    assert (await client.get("/guest")).status == 200                   # staff-run plays still reachable
    info = await (await client.get("/api/demo/plays")).json()
    assert [x["id"] for x in info["plays"]] == [p["id"]] and info["plays"][0]["youtube"]
    assert info["max_live"] == 2 and info["minutes_left_today"] == 180
    assert (await client.post("/api/demo/rooms", json={"id": "nope"})).status == 404


async def test_a_try_is_live_private_and_needs_no_sign_in(demo):
    client, p = demo
    room = await new_try(client, p["id"])
    page = await client.get(f"/d/{room}")
    assert page.status == 200 and page.headers["X-Frame-Options"] == "SAMEORIGIN"
    assert "frame-ancestors 'self'" in page.headers["Content-Security-Policy"]
    assert "frame-ancestors 'none'" in (await client.get("/")).headers["Content-Security-Policy"]
    assert (await client.get(f"/qr.svg?d={room}")).status == 200
    assert (await client.get("/qr.svg?d=nope")).status == 404
    phone = await client.ws_connect(f"/ws?d={room}")
    json.loads((await phone.receive()).data)
    audio = await client.ws_connect(f"/ws/demo-audio?d={room}")
    await audio.send_bytes(b"\x00\x00" * 1600)
    lines = set()
    end = asyncio.get_event_loop().time() + 5
    while asyncio.get_event_loop().time() < end and len(lines) < 5:
        try:
            s = json.loads((await asyncio.wait_for(phone.receive(), 0.5)).data)
        except asyncio.TimeoutError:
            continue
        if s.get("script"):
            lines.add(s["script"]["line"])
    assert len(lines) >= 5
    # Private: the staff list of running plays does not show it, so no other phone follows it.
    assert not any(x["live"] for x in await (await client.get("/plays")).json())
    await audio.close()
    await phone.close()
    await asyncio.sleep(0.1)
    assert client.app["demo_day"]["used"] > 0                            # counted against today's time
    assert (await client.get("/state?d=nope")).status == 404


async def test_limits_on_tries(demo, monkeypatch):
    client, p = demo
    monkeypatch.setattr(main, "DEMO_MAX_LIVE", 1)
    first = await client.ws_connect(f"/ws/demo-audio?d={await new_try(client, p['id'])}")
    await first.send_bytes(b"\x00\x00" * 1600)
    await asyncio.sleep(0.1)
    second = await client.ws_connect(f"/ws/demo-audio?d={await new_try(client, p['id'])}")
    assert "Other people are trying" in await closed_reason(second)
    await first.close()
    await asyncio.sleep(0.1)
    client.app["demo_day"]["used"] = main.DEMO_DAILY_S                  # today's time used up
    third = await client.ws_connect(f"/ws/demo-audio?d={await new_try(client, p['id'])}")
    assert "used up" in await closed_reason(third)


async def test_a_try_stops_by_itself(demo, monkeypatch):
    client, p = demo
    monkeypatch.setattr(main, "DEMO_RUN_MAX_S", 0.3)
    monkeypatch.setattr(main, "FORGOTTEN_CHECK_S", 0.05)
    audio = await client.ws_connect(f"/ws/demo-audio?d={await new_try(client, p['id'])}")
    await audio.send_bytes(b"\x00\x00" * 1600)
    assert "longest a run can last" in await closed_reason(audio)


async def test_too_many_tries_from_one_connection(demo, monkeypatch):
    client, p = demo
    monkeypatch.setattr(main, "DEMO_ROOMS_PER_HOUR", 2)
    await new_try(client, p["id"])
    await new_try(client, p["id"])
    assert (await client.post("/api/demo/rooms", json={"id": p["id"]})).status == 429
