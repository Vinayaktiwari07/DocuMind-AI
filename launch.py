"""Local Windows launcher. Bind exclusively to loopback and open the working port."""

from pathlib import Path
import os, socket, threading, webbrowser, time
import uvicorn

os.chdir(Path(__file__).resolve().parent)
from app.main import app


def run():
    sock = socket.socket()
    try:
        sock.bind(("127.0.0.1", 8787))
    except OSError:
        sock.bind(("127.0.0.1", 0))
    url = "http://127.0.0.1:" + str(sock.getsockname()[1]) + "/"
    print(
        "DocuMind AI is starting at " + url + "\nPress Ctrl+C to stop the local server.", flush=True
    )
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))

    def ready():
        for _ in range(200):
            if server.started:
                webbrowser.open(url)
                return
            time.sleep(0.1)

    threading.Thread(target=ready, daemon=True).start()
    server.run(sockets=[sock])


if __name__ == "__main__":
    run()
