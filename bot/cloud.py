"""Access to the Snowball user data in Firestore with a Firebase service account.

The site keeps each user's state as one JSON string in users/{uid}.data
(see index.html, the sync module). The bot reads it, changes it and writes
it back with a precondition on updateTime, so a change made on the site at
the same moment is never silently overwritten.

Needs: pip install google-auth requests, and bot/service-account.json
(Firebase console -> Project settings -> Service accounts -> Generate new private key).
"""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

KEY_FILE = Path(os.environ.get("SNOWBALL_SA", Path(__file__).resolve().parent / "service-account.json"))
DEVICE = "telegram"


class CloudError(Exception):
    pass


class Conflict(CloudError):
    pass


class Cloud:
    def __init__(self, key_file=KEY_FILE):
        from google.oauth2 import service_account  # imported lazily: optional dependency
        from google.auth.transport.requests import Request

        self._creds = service_account.Credentials.from_service_account_file(
            str(key_file), scopes=["https://www.googleapis.com/auth/datastore"])
        self._request = Request()
        project = json.loads(Path(key_file).read_text(encoding="utf-8"))["project_id"]
        self.base = f"https://firestore.googleapis.com/v1/projects/{project}/databases/(default)/documents/users/"

    def _token(self):
        if not self._creds.valid:
            self._creds.refresh(self._request)
        return self._creds.token

    def _call(self, method, url, body=None):
        req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None,
                                     headers={"Authorization": "Bearer " + self._token(), "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.loads(r.read().decode() or "{}")
        except urllib.error.HTTPError as err:
            text = err.read().decode(errors="replace")
            if err.code == 404:
                return None
            if err.code in (400, 409) and "FAILED_PRECONDITION" in text or err.code == 412:
                raise Conflict(text[:200]) from err
            raise CloudError(f"{err.code} {text[:200]}") from err
        except (urllib.error.URLError, TimeoutError, OSError) as err:
            raise CloudError(str(err)) from err

    def load(self, uid):
        """(state dict, updateTime) or (None, None) if the user has no data yet."""
        doc = self._call("GET", self.base + urllib.parse.quote(uid))
        if not doc or "data" not in doc.get("fields", {}):
            return None, None
        return json.loads(doc["fields"]["data"]["stringValue"]), doc["updateTime"]

    def save(self, uid, state, update_time):
        url = self.base + urllib.parse.quote(uid) + "?" + urllib.parse.urlencode(
            [("updateMask.fieldPaths", f) for f in ("data", "at", "device")]
            + [("currentDocument.updateTime", update_time)])
        body = {"fields": {
            "data": {"stringValue": json.dumps(state, ensure_ascii=False, separators=(",", ":"))},
            "at": {"integerValue": str(int(time.time() * 1000))},
            "device": {"stringValue": DEVICE},
        }}
        self._call("PATCH", url, body)

    def change(self, uid, fn, tries=4):
        """Load the state, apply fn(state) -> result, save. Retries if the site wrote in between."""
        for _ in range(tries):
            state, ut = self.load(uid)
            if state is None:
                raise CloudError("no data")
            result = fn(state)
            try:
                self.save(uid, state, ut)
                return result, state
            except Conflict:
                time.sleep(0.4)
        raise CloudError("busy")


def try_cloud():
    """Cloud instance, or None when the key or the libraries are missing."""
    if not KEY_FILE.exists():
        return None
    try:
        return Cloud()
    except Exception as err:  # noqa: BLE001 - run without the cloud rather than crash
        print(f"[cloud] выключено: {err}")
        return None
