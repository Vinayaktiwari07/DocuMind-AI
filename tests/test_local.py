"""Local API regression suite. Never opens a user's archive."""

import unittest, tempfile, os, json
from pathlib import Path
from fastapi.testclient import TestClient

temp = tempfile.TemporaryDirectory()
os.environ["DOCUMIND_DATA"] = temp.name
os.environ.pop("DOCUMIND_SETUP_KEY", None)
from app.main import app, db, ROOT


def client():
    return TestClient(app, headers={"X-DocuMind": "1"})


def details(name="admin", role="Admin"):
    return dict(name=name, password="test-only-56789", role=role)


class Archive(unittest.TestCase):
    def setUp(self):
        with db() as c:
            for table in ["docs", "users", "audit", "sessions", "attempts"]:
                c.execute("DELETE FROM " + table)
        self.a = client()
        assert self.a.post("/api/setup", json=details()).status_code == 200
        self.doc = json.loads((ROOT / "static/samples/sample-1.json").read_text("utf8"))
        self.path = "/api/docs/" + self.doc["id"]

    def role(self, r):
        d = details("student", r)
        self.assertEqual(self.a.post("/api/users", json=d).status_code, 200)
        b = client()
        self.assertEqual(b.post("/api/login", json=d).status_code, 200)
        return b

    def test_fresh_setup_and_unique_admin(self):
        self.assertFalse(self.a.get("/api/session").json()["setup"])
        self.assertEqual(self.a.post("/api/setup", json=details()).status_code, 409)
        with db() as c:
            self.assertNotEqual(
                c.execute("SELECT digest FROM users").fetchone()[0], details()["password"]
            )

    def test_protected_routes(self):
        self.assertEqual(client().get("/api/docs").status_code, 401)
        self.assertEqual(TestClient(app).post("/api/login", json=details()).status_code, 403)
        self.assertEqual(self.a.get("/data/archive.sqlite3").status_code, 404)

    def test_reader_permissions(self):
        b = self.role("Reader")
        self.assertEqual(self.a.put(self.path, json=self.doc).status_code, 200)
        self.assertEqual(b.get(self.path).status_code, 403)
        self.assertEqual(b.get("/api/docs").json(), [])
        self.assertEqual(b.put(self.path, json=self.doc).status_code, 403)
        self.doc.update(version=1, state="verified")
        self.a.put(self.path, json=self.doc)
        self.assertEqual(b.get(self.path).json()["version"], 2)
        self.assertEqual(b.get("/api/users").status_code, 403)

    def test_editor_and_disabled_account(self):
        b = self.role("Editor")
        self.assertEqual(b.put(self.path, json=self.doc).status_code, 200)
        self.assertEqual(b.delete(self.path + "?version=1").status_code, 403)
        self.a.post("/api/users/student/toggle")
        self.assertEqual(b.get(self.path).status_code, 401)
        self.assertEqual(b.post("/api/login", json=details("student", "Editor")).status_code, 401)

    def test_edit_and_conflict(self):
        self.a.put(self.path, json=self.doc)
        self.assertEqual(self.a.put(self.path, json=self.doc).status_code, 409)
        self.doc["pages"][0]["text"] = "Corrected text"
        self.doc.update(version=1)
        self.assertEqual(self.a.put(self.path, json=self.doc).json()["text"], "Corrected text")
        self.assertEqual(self.a.delete(self.path + "?version=1").status_code, 409)
        self.assertEqual(self.a.delete(self.path + "?version=2").status_code, 200)
        self.assertEqual(len(self.a.get("/api/audit").json()), 3)

    def test_scan_validation(self):
        self.doc["pages"][0]["image"] = "https://example.org/image.jpeg"
        self.assertEqual(self.a.put(self.path, json=self.doc).status_code, 400)
        self.doc.update(pages=[])
        self.assertEqual(self.a.put(self.path, json=self.doc).status_code, 422)

    def test_multi_page(self):
        self.doc["pages"] *= 2
        self.doc["id"] = "eb0bfc9e-be9f-4560-bfec-1739fdf99ab2"
        for p in self.doc["pages"]:
            p["image"] = "data:image/jpeg;base64,/9j/2Q=="
        resp = self.a.put("/api/docs/" + self.doc["id"], json=self.doc)
        self.assertEqual(resp.json()["count"], 2)
        self.assertEqual(self.a.get("/api/docs").json()[0]["count"], 2)

    def test_assets_and_logout(self):
        for path in ("/", "/client.js", "/ocr/eng.traineddata", "/ocr/pdf.worker.min.mjs"):
            self.assertEqual(self.a.get(path).status_code, 200)
        self.assertEqual(self.a.post("/api/logout").status_code, 200)
        self.assertEqual(self.a.get("/api/docs").status_code, 401)


if __name__ == "__main__":
    unittest.main()
