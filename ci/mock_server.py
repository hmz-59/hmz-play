# Faux serveur HMZ pour la vérification automatique sur l'émulateur (joignable en 10.0.2.2:8765).
# GET /api/driver : sans réservation, puis une réservation « à accepter » dès que le fichier flag existe.
import json, os, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
LOG = sys.argv[1]
state = {"status": "pending"}
def snap():
    b = []
    if os.path.exists(LOG + ".flag"):
        b.append({"id": "b1", "date": "2026-12-10", "time": "15:10", "name": "M. Laurent", "from": "Place Rihour, Lille",
                  "to": "Aéroport Lille-Lesquin", "note": "2 valises", "status": state["status"], "price": 38,
                  "flight": "", "bon": None, "passengers": 1, "km": 11.2, "min": 22, "partner": {"name": "Hôtel Carlton"},
                  "room": "204", "offer": None, "unread": 0, "messages": []})
    return {"profile": {"slug": "hamza", "rates": {"costPerKm": 0.15, "targetHourly": 30},
                        "alerts": {"trains": True, "flights": True, "shows": True, "matches": True, "reminders": True, "offsets": [60, 30, 10], "reminderOffsets": [60, 15], "push": True}},
            "day": {"total": 185, "count": 6}, "bookings": b}
class H(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        with open(LOG, "a") as f: f.write(f"GET {self.path} key={self.headers.get('x-hmz-key')}\n")
        if self.path.startswith("/api/driver"): return self._send(200, snap())
        if self.path.startswith("/api/pair"): return self._send(200, {"waiting": True})
        self._send(404, {})
    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0); a = json.loads(self.rfile.read(n) or b"{}")
        with open(LOG, "a") as f: f.write(f"POST {self.path} {json.dumps(a)}\n")
        if self.path.startswith("/api/pair"): return self._send(200, {"code": "482915", "secret": "s", "url": "http://10.0.2.2:8765/relier?c=482915"})
        if a.get("action") == "accept": state["status"] = "accepted"
        self._send(200, snap())
    def log_message(self, *a): pass
HTTPServer(("0.0.0.0", 8765), H).serve_forever()
