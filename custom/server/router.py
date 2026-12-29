#!/usr/bin/env python3
"""Front router: /ws/<cc>-<secret> -> per-region sing-box inbound port
(from regions-state.json, reloaded on change); /app/regions.json -> region list.
Lets tunnel use one wildcard ingress; new regions need no tunnel change."""
import asyncio, json, pathlib, re

BASE = pathlib.Path("/opt/arman-panel")
_cache = {"mtime": 0, "state": {}, "secret": ""}

def load_state():
    try:
        m = (BASE / "regions-state.json").stat().st_mtime
        if m != _cache["mtime"]:
            _cache["state"] = json.loads((BASE / "regions-state.json").read_text())
            _cache["secret"] = json.loads((BASE / "secrets.json").read_text())["path_secret"]
            _cache["mtime"] = m
    except Exception:
        pass
    return _cache

async def pipe(reader, writer):
    try:
        while True:
            data = await reader.read(65536)
            if not data: break
            writer.write(data); await writer.drain()
    except Exception:
        pass
    finally:
        try: writer.close()
        except Exception: pass

async def handle(reader, writer):
    try:
        head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=15)
    except Exception:
        writer.close(); return
    try:
        line = head.split(b"\r\n", 1)[0].decode("latin1")
        method, path = line.split(" ")[0], line.split(" ")[1]
        path = path.split("?")[0]
    except Exception:
        writer.close(); return
    if path == "/app/regions.json" and method == "GET":
        try: body = (BASE / "regions.json").read_bytes()
        except Exception: body = b"[]"
        writer.write(b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n"
                     b"Cache-Control: no-store\r\nContent-Length: " +
                     str(len(body)).encode() + b"\r\n\r\n" + body)
        await writer.drain(); writer.close(); return
    st = load_state()
    m = re.fullmatch(r"/ws/([a-z]{2})-(.+)", path)
    port = None
    if m and m.group(2) == st["secret"]:
        entry = st["state"].get(m.group(1).upper()) or {}
        port = entry.get("ws")
    if not port:
        writer.write(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n")
        await writer.drain(); writer.close(); return
    try:
        up_r, up_w = await asyncio.wait_for(
            asyncio.open_connection("127.0.0.1", port), timeout=10)
    except Exception:
        writer.write(b"HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n")
        await writer.drain(); writer.close(); return
    up_w.write(head); await up_w.drain()
    await asyncio.gather(pipe(reader, up_w), pipe(up_r, writer))

async def main():
    server = await asyncio.start_server(handle, "127.0.0.1", 18080)
    async with server:
        await server.serve_forever()

if __name__ == "__main__":
    asyncio.run(main())
