import sys, tempfile, unittest
from pathlib import Path
from datetime import datetime, timedelta
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import auth, database, workflow, notifications, beneficiary_needs as needs
from fastapi.testclient import TestClient
import api

H = {"x-savebite": "1"}


class Api(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        database.DATA_DIR = Path(self.tmp.name); database.DB_PATH = database.DATA_DIR / "savebite.db"
        database.init_db(); auth.init_auth_db(); workflow.init_workflow_db(); notifications.init_notifications_db()
        auth.local_admin_setup("admin", "Manager", "AdminPassword123!")
        self.c = TestClient(api.app)
        self.admin = TestClient(api.app)
        self.admin.post("/api/login", json={"username": "admin", "password": "AdminPassword123!"}, headers=H)

    def tearDown(self):
        self.tmp.cleanup()

    def approve(self, username):
        acc = next(a for a in self.admin.get("/api/admin/restaurants").json() if a["username"] == username)
        r = self.admin.post(f"/api/admin/restaurants/{acc['id']}", json={"active": True, "approve": True}, headers=H)
        self.assertEqual(r.status_code, 200, r.text)

    def test_flow(self):
        c = self.c
        self.assertIsNone(c.get("/api/me").json())
        self.assertEqual(c.post("/api/register", json={"username": "alpha", "display_name": "Alpha", "password": "x"}).status_code, 403)
        self.assertEqual(c.post("/api/register", json={"username": "alpha", "display_name": "Alpha", "password": "RestaurantAlpha123!"}, headers=H).status_code, 200)
        # a new account waits for the administrator
        self.assertEqual(c.post("/api/login", json={"username": "alpha", "password": "RestaurantAlpha123!"}, headers=H).status_code, 400)
        self.approve("alpha")
        self.assertEqual(c.post("/api/login", json={"username": "alpha", "password": "RestaurantAlpha123!"}, headers=H).json()["role"], "restaurant")
        place = c.get("/api/restaurants").json()[0]
        when = (datetime.now() + timedelta(hours=5)).strftime("%Y-%m-%dT%H:%M")
        d = c.post("/api/donations", json={"place_id": place["id"], "food_category": "cooked", "meals": 30, "deadline": when, "confirmed": True}, headers=H)
        self.assertEqual(d.status_code, 200, d.text)
        did = d.json()["id"]
        self.assertEqual(self.admin.get("/api/admin/restaurants").status_code, 200)
        self.assertEqual(c.get("/api/admin/restaurants").status_code, 403)
        ben = self.admin.get("/api/beneficiaries").json()[0]
        n = self.admin.post("/api/needs", json={"place_id": ben["place_id"], "address": "Addr", "category": needs.CATEGORIES[0], "people": 40, "meals_requested": 20, "urgency": 3, "food_types": ["cooked"], "needed_by": when, "confirmed": True}, headers=H)
        self.assertEqual(n.status_code, 200, n.text)
        rec = c.get(f"/api/donations/{did}/recommendations").json()
        self.assertTrue(rec["items"], rec)
        best = rec["items"][0]
        r = c.post("/api/reservations", json={"donation_id": did, "need_id": best["need_id"], "quantity": best["proposed_meals"], "need_revision": best["need_revision"], "expected_available": 30, "food_category": "cooked", "token": "tok_" + "a" * 20, "confirmed": True}, headers=H)
        self.assertEqual(r.status_code, 200, r.text)
        res = r.json()
        self.assertEqual(res["phase"], "pending")
        t = c.post(f"/api/reservations/{res['id']}/transition", json={"action": "start", "revision": res["revision"], "token": "tok_" + "b" * 20, "confirmed": True}, headers=H)
        self.assertEqual(t.json()["phase"], "in_transit")
        s = c.get("/api/summary").json()
        self.assertEqual(s["available_meals"], 10)
        other = TestClient(api.app)
        other.post("/api/register", json={"username": "bravo", "display_name": "Bravo", "password": "RestaurantBravo123!"}, headers=H)
        self.approve("bravo")
        other.post("/api/login", json={"username": "bravo", "password": "RestaurantBravo123!"}, headers=H)
        self.assertEqual(other.get("/api/donations").json(), [])
        self.assertEqual(other.get(f"/api/donations/{did}/recommendations").status_code, 403)
        c.post("/api/logout", headers=H)
        self.assertIsNone(c.get("/api/me").json())



    def test_charity_account(self):
        """A charity signs up for its own place, sees reservations coming to it, and confirms receipt."""
        when = (datetime.now() + timedelta(hours=5)).strftime("%Y-%m-%dT%H:%M")
        ben = self.c.get("/api/charities").json()[0]
        ch = TestClient(api.app)
        self.assertEqual(ch.post("/api/register", json={"username": "charity1", "password": "CharityPass123!", "kind": "charity", "place_id": ben["id"]}, headers=H).status_code, 200)
        dup = TestClient(api.app).post("/api/register", json={"username": "charity2", "password": "CharityPass123!", "kind": "charity", "place_id": ben["id"]}, headers=H)
        self.assertEqual(dup.status_code, 400)
        self.approve("charity1")
        me = ch.post("/api/login", json={"username": "charity1", "password": "CharityPass123!"}, headers=H).json()
        self.assertEqual((me["role"], me["place_id"]), ("charity", ben["id"]))
        # its own need, not another charity's
        other = self.c.get("/api/charities").json()[1]
        base = {"address": "Addr", "category": needs.CATEGORIES[0], "people": 10, "meals_requested": 20, "urgency": 3, "food_types": ["cooked"], "needed_by": when, "confirmed": True}
        self.assertEqual(ch.post("/api/needs", json=dict(base, place_id=other["id"]), headers=H).status_code, 403)
        self.assertEqual(ch.post("/api/needs", json=dict(base, place_id=ben["id"]), headers=H).status_code, 200)
        self.assertEqual(len(ch.get("/api/needs").json()), 1)
        # a restaurant reserves for it
        r = TestClient(api.app)
        r.post("/api/register", json={"username": "resto", "display_name": "Resto", "password": "RestaurantResto123!"}, headers=H)
        self.approve("resto")
        r.post("/api/login", json={"username": "resto", "password": "RestaurantResto123!"}, headers=H)
        place = r.get("/api/restaurants").json()[0]
        did = r.post("/api/donations", json={"place_id": place["id"], "food_category": "cooked", "meals": 10, "deadline": when, "confirmed": True}, headers=H).json()["id"]
        item = next(i for i in r.get(f"/api/donations/{did}/recommendations").json()["items"] if i["place_id"] == ben["id"])
        res = r.post("/api/reservations", json={"donation_id": did, "need_id": item["need_id"], "quantity": 10, "need_revision": item["need_revision"], "expected_available": 10, "food_category": "cooked", "token": "tok_" + "c" * 20, "confirmed": True}, headers=H).json()
        self.assertEqual([x["id"] for x in ch.get("/api/reservations").json()], [res["id"]])
        self.assertTrue(ch.get("/api/notifications").json()["unread"] >= 1)
        # the charity cannot start or cancel, only confirm receipt once it is on the way
        self.assertEqual(ch.post(f"/api/reservations/{res['id']}/transition", json={"action": "cancel", "revision": res["revision"], "token": "tok_" + "d" * 20, "confirmed": True}, headers=H).status_code, 403)
        t = r.post(f"/api/reservations/{res['id']}/transition", json={"action": "start", "revision": res["revision"], "token": "tok_" + "e" * 20, "confirmed": True}, headers=H).json()
        done = ch.post(f"/api/reservations/{res['id']}/transition", json={"action": "deliver", "revision": t["revision"], "token": "tok_" + "f" * 20, "confirmed": True}, headers=H)
        self.assertEqual(done.json()["phase"], "delivered", done.text)
        self.assertEqual(ch.get("/api/summary").json()["delivered"], 10)
        # photos: owner uploads, the charity may look, others may not
        png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        self.assertEqual(r.post(f"/api/donations/{did}/photo", json={"data": png}, headers=H).status_code, 200)
        self.assertEqual(ch.get(f"/api/donations/{did}/photo").status_code, 200)
        self.assertEqual(self.c.get(f"/api/donations/{did}/photo").status_code, 401)
        self.assertEqual(r.post(f"/api/donations/{did}/photo", json={"data": "data:text/plain;base64,aGVsbG8="}, headers=H).status_code, 400)
        # the month report counts it
        rep = self.admin.get("/api/admin/report", params={"month": datetime.now().strftime("%Y-%m")}).json()
        self.assertEqual((rep["meals_donated"], rep["meals_delivered"]), (10, 10))
        self.assertEqual(self.admin.get("/api/admin/report.csv", params={"month": datetime.now().strftime("%Y-%m")}).status_code, 200)
        self.assertEqual(r.get("/api/admin/report", params={"month": "2026-01"}).status_code, 403)


if __name__ == "__main__":
    unittest.main()
