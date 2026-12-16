"""DocuMind's local SQLite API. Serve on loopback or behind a trusted HTTPS proxy."""

from contextlib import contextmanager
from pathlib import Path
from datetime import datetime, timezone
import time, os, secrets, hashlib, sqlite3, json, hmac, mimetypes
from fastapi import FastAPI, Request, Response, HTTPException, Depends
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from typing import Literal

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.environ.get("DOCUMIND_DATA", ROOT / "data"))
DATA.mkdir(parents=True, exist_ok=True)
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


@contextmanager
def db():
    c = sqlite3.connect(DATA / "archive.sqlite3", timeout=8)
    c.row_factory = sqlite3.Row
    try:
        with c:
            yield c
    finally:
        c.close()


with db() as c:
    c.executescript("""
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY COLLATE NOCASE,
      salt TEXT, digest TEXT,role TEXT,enabled INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,user TEXT,expires REAL);
    CREATE TABLE IF NOT EXISTS docs(id TEXT PRIMARY KEY,version INTEGER,summary TEXT,payload TEXT);
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,actor TEXT,doc TEXT,action TEXT,at TEXT);
    CREATE TABLE IF NOT EXISTS attempts(addr TEXT,at REAL);
    """)


def err(code, detail):
    raise HTTPException(status_code=code, detail=detail)


def now():
    return datetime.now(timezone.utc).isoformat()


def token(r):
    return hashlib.sha256(r.cookies.get("dm_session", "").encode()).hexdigest()


def digest(salt, pw):
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 600000).hex()


def require(r: Request):
    with db() as c:
        user = c.execute(
            "SELECT name,role FROM sessions JOIN users ON user=name WHERE id=? AND expires>? AND enabled=1",
            (token(r), time.time()),
        ).fetchone()
        if not user:
            err(401, "Please sign in again.")
        return dict(user)


def admin(u=Depends(require)):
    if u["role"] != "Admin":
        err(403, "Administrator access required.")
    return u


def editor(u=Depends(require)):
    if u["role"] == "Reader":
        err(403, "This account has read-only access.")
    return u


@app.middleware("http")
async def boundaries(r: Request, call_next):
    if r.method not in {"GET", "HEAD"}:
        if r.headers.get("x-documind") != "1":
            return JSONResponse({"detail": "Missing client header."}, 403)
        if int(r.headers.get("content-length", "0")) > 16 * 1024 * 1024:
            return JSONResponse({"detail": "Record too large."}, 413)
    res = await call_next(r)
    if r.url.path.startswith("/api/"):
        res.headers["Cache-Control"] = "no-store"
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["X-Frame-Options"] = "DENY"
    return res


@app.get("/api/session")
def session(r: Request):
    with db() as c:
        setup = not c.execute("SELECT 1 FROM users LIMIT 1").fetchone()
    try:
        user = require(r)
    except HTTPException:
        user = None
    return dict(setup=setup, user=user, cloud=False)


class Login(BaseModel):
    name: str = Field(pattern=r"^[A-Za-z0-9_.-]{3,32}$")
    password: str = Field(min_length=10, max_length=160)
    role: Literal["Admin", "Editor", "Reader"] = "Reader"


def create_user(c, cred, role):
    salt = secrets.token_hex(16)
    try:
        c.execute(
            "INSERT INTO users(name,salt,digest,role) VALUES(?,?,?,?)",
            (cred.name, salt, digest(salt, cred.password), role),
        )
    except sqlite3.IntegrityError:
        err(409, "That username is taken.")


@app.post("/api/setup")
def setup(cred: Login, r: Request, response: Response):
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        if c.execute("SELECT 1 FROM users").fetchone():
            err(409, "An administrator already exists.")
        code = os.environ.get("DOCUMIND_SETUP_KEY")
        if code and not hmac.compare_digest(code, r.headers.get("X-Setup", "")):
            err(403, "Check the setup key.")
        create_user(c, cred, "Admin")
    return login(cred, r, response)


@app.post("/api/login")
def login(cred: Login, r: Request, response: Response):
    ip = r.client.host if r.client else "local"
    with db() as c:
        c.execute("DELETE FROM attempts WHERE at<?", (time.time() - 300,))
        if c.execute("SELECT COUNT(*) FROM attempts WHERE addr=?", (ip,)).fetchone()[0] >= 10:
            err(429, "Try again in five minutes.")
        u = c.execute("SELECT * FROM users WHERE name=? AND enabled=1", (cred.name,)).fetchone()
    valid = hmac.compare_digest(
        digest(u["salt"] if u else "ff" * 16, cred.password), u["digest"] if u else ""
    )
    if not valid:
        with db() as c:
            c.execute("INSERT INTO attempts VALUES (?,?)", (ip, time.time()))
        err(401, "Incorrect username or password.")
    key = secrets.token_urlsafe(32)
    with db() as c:
        c.execute("DELETE FROM sessions WHERE expires<? OR id=?", (time.time(), token(r)))
        c.execute(
            "INSERT INTO sessions VALUES (?,?,?)",
            (hashlib.sha256(key.encode()).hexdigest(), u["name"], time.time() + 28800),
        )
    response.set_cookie(
        "dm_session",
        key,
        httponly=True,
        samesite="strict",
        secure=r.url.scheme == "https",
        max_age=28800,
    )
    return dict(name=u["name"], role=u["role"])


@app.post("/api/logout")
def logout(r: Request, response: Response):
    with db() as c:
        c.execute("DELETE FROM sessions WHERE id=?", (token(r),))
    response.delete_cookie("dm_session")
    return {}


@app.get("/api/users")
def users(u=Depends(admin)):
    with db() as c:
        return [dict(x) for x in c.execute("SELECT name,role,enabled FROM users ORDER BY name")]


@app.post("/api/users")
def add_user(cred: Login, u=Depends(admin)):
    with db() as c:
        create_user(c, cred, cred.role)
    return {}


@app.post("/api/users/{name}/toggle")
def toggle(name: str, u=Depends(admin)):
    if name.lower() == u["name"].lower():
        err(409, "You cannot disable your own account.")
    with db() as c:
        c.execute("UPDATE users SET enabled=1-enabled WHERE name=?", (name,))
        c.execute("DELETE FROM sessions WHERE user=? COLLATE NOCASE", (name,))
    return {}


@app.get("/api/docs")
def docs(u=Depends(require)):
    with db() as c:
        rows = [json.loads(x[0]) for x in c.execute("SELECT summary FROM docs")]
        return [d for d in rows if u["role"] != "Reader" or d["state"] != "review"]


@app.get("/api/docs/{id}")
def detail(id: str, u=Depends(require)):
    with db() as c:
        row = c.execute("SELECT payload FROM docs WHERE id=?", (id,)).fetchone()
        if not row:
            err(404, "Record not found.")
        d = json.loads(row[0])
        if u["role"] == "Reader" and d["state"] != "verified":
            err(403, "Review is restricted.")
        return d


class Page(BaseModel):
    text: str = Field(max_length=50000)
    image: str = Field(max_length=12000000)
    confidence: float = Field(ge=0, le=100)
    boxes: list[dict] = Field(default_factory=list, max_length=100)
    angle: float = 0


class Record(BaseModel):
    id: str = Field(pattern=r"^(?:sample-[0-7]|[a-f0-9-]{36})$")
    title: str = Field(min_length=1, max_length=180)
    fields: dict[str, str]
    kind: Literal["Application", "Certificate", "Form", "Letter", "Notice", "Other"]
    state: Literal["review", "verified"]
    version: int = Field(ge=0)
    pages: list[Page] = Field(min_length=1, max_length=8)
    filename: str = Field(max_length=250)
    prediction: dict
    sample: bool = False


@app.put("/api/docs/{id}")
def save(id: str, item: Record, u=Depends(editor)):
    if id != item.id or not item.title.strip():
        err(400, "Check the title or identifier.")
    if any(
        not (p.image.startswith("data:image/jpeg;base64,") or p.image == f"/samples/{id}.jpg")
        for p in item.pages
    ):
        err(400, "Only embedded scan images are allowed.")
    d = item.model_dump()
    d.update(updated=now(), version=item.version + 1, by=u["name"], sample=id.startswith("sample-"))
    summary = {k: v for k, v in d.items() if k != "pages"}
    summary.update(
        text="\n".join(p.text for p in item.pages),
        count=len(item.pages),
        confidence=round(sum(p.confidence for p in item.pages) / len(item.pages)),
    )
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        existing = c.execute("SELECT version FROM docs WHERE id=?", (id,)).fetchone()
        if (existing[0] if existing else 0) != item.version:
            err(409, "Another session changed this record. Reopen it before saving.")
        c.execute(
            "INSERT OR REPLACE INTO docs VALUES(?,?,?,?)",
            (id, d["version"], json.dumps(summary), json.dumps(d)),
        )
        c.execute(
            "INSERT INTO audit(actor,doc,action,at) VALUES(?,?,?,?)",
            (u["name"], id, item.state, d["updated"]),
        )
    return summary


@app.delete("/api/docs/{id}")
def remove(id: str, version: int, u=Depends(admin)):
    with db() as c:
        if not c.execute("DELETE FROM docs WHERE id=? AND version=?", (id, version)).rowcount:
            err(409, "Reopen the record before removing it.")
        c.execute(
            "INSERT INTO audit(actor,doc,action,at) VALUES(?,?,?,?)",
            (u["name"], id, "remove", now()),
        )
    return {}


@app.get("/api/audit")
def audit(u=Depends(admin)):
    with db() as c:
        return [dict(a) for a in c.execute("SELECT * FROM audit ORDER BY id DESC LIMIT 60")]


# Some Windows registries lack .mjs or override the JavaScript mapping.
for suffix in (".js", ".mjs"):
    mimetypes.add_type("application/javascript", suffix)
mimetypes.add_type("text/css", ".css")
app.mount("/", StaticFiles(directory=ROOT / "static", html=True), name="client")
