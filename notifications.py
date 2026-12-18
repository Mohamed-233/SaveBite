"""Messages inside the site: a reservation for a charity, a delivery that started,
an account waiting for approval, a password reset request, a message to the team."""
import time

import auth
import database

KEEP_DAYS = 60


def init_notifications_db():
    with database.get_connection() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id),
            text TEXT NOT NULL,
            link TEXT NOT NULL DEFAULT '',
            created_at REAL NOT NULL,
            read INTEGER NOT NULL DEFAULT 0)""")
        con.execute("CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id, id)")
        con.execute("DELETE FROM notifications WHERE created_at < ?", (time.time() - KEEP_DAYS * 86400,))


def _send(con, user_ids, text, link=""):
    now = time.time()
    for uid in {u for u in user_ids if u}:
        con.execute("INSERT INTO notifications(user_id,text,link,created_at) VALUES(?,?,?,?)", (uid, text[:300], link, now))


def to_admins(text, link=""):
    with database.get_connection() as con:
        ids = [r["id"] for r in con.execute("SELECT id FROM users WHERE role='admin' AND active=1")]
        _send(con, ids, text, link)


def about_reservation(allocation_id, event):
    """Tell the other side of a reservation what just happened."""
    with database.get_connection() as con:
        a = con.execute("SELECT * FROM allocations WHERE id=?", (allocation_id,)).fetchone()
        if a is None:
            return
        donation = con.execute("SELECT owner_user_id, donor_name FROM donations WHERE id=?", (a["donation_id"],)).fetchone()
        need = con.execute("SELECT place_id, place_name FROM beneficiary_needs WHERE id=?", (a["need_id"],)).fetchone()
        charity = [r["id"] for r in con.execute(
            "SELECT id FROM users WHERE role='charity' AND active=1 AND approved=1 AND place_id=?", (need["place_id"] if need else "",))]
        owner = [donation["owner_user_id"]] if donation else []
        meals, rest, place = a["quantity"], donation["donor_name"] if donation else "", need["place_name"] if need else ""
        link = f"/app/reservations/{allocation_id}"
        if event == "reserved":
            _send(con, charity, f"{rest} حجز لكم {meals} وجبة. هتوصلكم قريب.", link)
        elif event == "start":
            _send(con, charity, f"التوصيل بدأ: {meals} وجبة من {rest} في الطريق ليكم.", link)
        elif event == "deliver":
            _send(con, owner + charity, f"اتسلّم: {meals} وجبة وصلت لـ {place}. شكرًا!", link)
        elif event == "cancel":
            _send(con, owner + charity, f"اتلغى حجز {meals} وجبة من {rest} لـ {place}.", link)


def mine(limit=30):
    with database.get_connection() as con:
        user = auth.actor(con)
        rows = con.execute("SELECT id,text,link,created_at,read FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT ?",
                           (user["id"], limit)).fetchall()
        unread = con.execute("SELECT COUNT(*) FROM notifications WHERE user_id=? AND read=0", (user["id"],)).fetchone()[0]
    return {"items": [dict(r) for r in rows], "unread": unread}


def mark_read():
    with database.get_connection() as con:
        user = auth.actor(con)
        con.execute("UPDATE notifications SET read=1 WHERE user_id=? AND read=0", (user["id"],))
