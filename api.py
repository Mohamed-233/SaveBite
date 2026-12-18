"""SaveBite web server: a JSON API over the existing modules, plus the built site.

Every request runs inside the caller's own session (auth.use_session), so the
same ownership and role checks as the original app apply here.
"""
import base64
import csv
import io
import json
import sqlite3
import time
from contextlib import asynccontextmanager
from datetime import datetime
from functools import lru_cache
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response as RawResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import allocations
import auth
import beneficiary_needs as needs
import data_reset
import database
import notifications
import routing_data
import workflow
from astar_routing import RoutingError, alternative_route_points, route_directions
from locations import CARE_PLACES, canonical_pickup, get_restaurants
from priority import WEIGHTS, rank_recipients
from validation import MAX_ADDRESS_LENGTH, MAX_MEALS, MAX_NAME_LENGTH, MAX_PICKUP_DAYS, MIN_MEALS, validate_donation

BASE = Path(__file__).resolve().parent
DIST = BASE / "web" / "dist"
COOKIE = "sb_session"
FORMAT = database.DATETIME_FORMAT

@asynccontextmanager
async def lifespan(_app):
    database.init_db()
    auth.init_auth_db()
    workflow.init_workflow_db()
    notifications.init_notifications_db()
    yield


app = FastAPI(title="SaveBite", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
# the 3D city data and the scripts are big text files; compressed they are about a fifth
app.add_middleware(GZipMiddleware, minimum_size=1024)


# ---------- request plumbing ----------
@app.middleware("http")
async def guard(request: Request, call_next):
    # Mutations must come from our own page: a custom header cannot be sent
    # cross-site without a CORS preflight, which this server never grants.
    if request.url.path.startswith("/api/") and request.method not in ("GET", "HEAD"):
        if request.headers.get("x-savebite") != "1":
            return JSONResponse({"detail": "طلب غير مسموح."}, status_code=403)
    response = await call_next(request)
    path = request.url.path
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    elif path.startswith("/assets/"):
        # file names carry a hash of their content, so they never change
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif path.startswith(("/city/", "/img/", "/favicon")):
        response.headers["Cache-Control"] = "public, max-age=86400"
    else:
        response.headers["Cache-Control"] = "no-cache"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    return response


def call(request: Request, fn, *args, **kwargs):
    """Run fn as the signed-in user and turn domain errors into HTTP errors."""
    token = request.cookies.get(COOKIE)
    try:
        with auth.use_session(token):
            return fn(*args, **kwargs)
    except auth.AccessDenied as error:
        status = 401 if not token or "سجّل الدخول" in str(error) or "انتهت" in str(error) else 403
        raise HTTPException(status, str(error)) from None
    except (allocations.ReservationConflict, needs.ConflictError) as error:
        raise HTTPException(409, str(error)) from None
    except RoutingError as error:
        raise HTTPException(503, str(error)) from None
    except ValueError as error:
        raise HTTPException(400, str(error)) from None
    except sqlite3.Error:
        raise HTTPException(500, "تعذر الوصول للبيانات؛ حاول مرة تانية.") from None


def parse_local(value: str) -> datetime:
    try:
        return datetime.fromisoformat(value).replace(second=0, microsecond=0, tzinfo=None)
    except (TypeError, ValueError):
        raise HTTPException(400, "التاريخ أو الوقت غير صحيح.") from None


def status_of(row, now):
    deadline = datetime.strptime(row["pickup_deadline"], FORMAT)
    if row["status"] == database.STATUS_AVAILABLE and deadline <= now:
        return "expired"
    return row["status"]


# ---------- accounts ----------
class Login(BaseModel):
    username: str
    password: str


class Register(BaseModel):
    username: str
    display_name: str = ""
    password: str
    kind: str = "restaurant"
    place_id: str | None = None


class ResetRequest(BaseModel):
    username: str
    note: str = ""


class ContactIn(BaseModel):
    name: str
    reach: str
    message: str


class PasswordChange(BaseModel):
    old: str
    new: str


@app.get("/api/me")
def me(request: Request):
    """The signed-in account, or null for a visitor (not an error: most visitors are signed out)."""
    if not request.cookies.get(COOKIE):
        return None
    try:
        with auth.use_session(request.cookies.get(COOKIE)):
            return auth.current_user()
    except auth.AccessDenied:
        return None


@app.post("/api/login")
def login(body: Login, request: Request, response: Response):
    try:
        token = auth.login(body.username, body.password)
    except ValueError as error:
        raise HTTPException(400, str(error)) from None
    # over https (when the site is online) the cookie is never sent in plain text
    response.set_cookie(COOKIE, token, httponly=True, samesite="lax", max_age=auth.SESSION_SECONDS, path="/",
                        secure=request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https")
    with auth.use_session(token):
        return auth.current_user()


@app.post("/api/logout")
def logout(request: Request, response: Response):
    auth.logout(request.cookies.get(COOKIE))
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@app.post("/api/register")
def register(body: Register):
    try:
        auth.register_restaurant(body.username, body.display_name, body.password, kind=body.kind, place_id=body.place_id)
    except ValueError as error:
        raise HTTPException(400, str(error)) from None
    kind = "جمعية" if body.kind == "charity" else "مطعم"
    notifications.to_admins(f"حساب {kind} جديد مستني موافقتك: {body.username}", "/app/admin?tab=accounts")
    return {"ok": True, "pending": True}


def _public_budget(bucket, limit, seconds):
    """Small rate limit for the public forms below."""
    with database.get_connection() as con:
        con.execute("BEGIN IMMEDIATE")
        if not auth._throttle(con, bucket, limit, seconds):
            raise HTTPException(429, "طلبات كتير؛ جرّب بعد شوية.")


@app.post("/api/password-reset-request")
def password_reset_request(body: ResetRequest):
    """No mail server here, so the request goes to the administrator, who sets a new password."""
    _public_budget("reset:global", 20, 3600)
    name = body.username.strip()[:60]
    if not name:
        raise HTTPException(400, "اكتب اسم المستخدم.")
    note = body.note.strip()[:200]
    notifications.to_admins(f"طلب إعادة تعيين كلمة المرور للحساب {name}" + (f"؛ ملاحظة: {note}" if note else ""), "/app/admin?tab=accounts")
    return {"ok": True}


@app.post("/api/contact")
def contact(body: ContactIn):
    _public_budget("contact:global", 30, 3600)
    name, reach, message = body.name.strip()[:80], body.reach.strip()[:120], body.message.strip()[:1000]
    if not name or not reach or len(message) < 5:
        raise HTTPException(400, "اكتب اسمك وطريقة نتواصل بيها معاك ورسالتك.")
    notifications.to_admins(f"رسالة من {name} ({reach}): {message}")
    return {"ok": True}


@app.post("/api/password")
def change_password(body: PasswordChange, request: Request, response: Response):
    call(request, auth.change_password, body.old, body.new)
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


# ---------- reference data ----------
@app.get("/api/meta")
def meta():
    return {
        "has_admin": auth.has_admin(),
        "food_types": needs.FOOD_TYPES,
        "urgency": needs.URGENCY,
        "categories": needs.CATEGORIES,
        "need_statuses": needs.STATUSES,
        "weights": WEIGHTS,
        "limits": {"min_meals": MIN_MEALS, "max_meals": MAX_MEALS, "max_pickup_days": MAX_PICKUP_DAYS, "name": MAX_NAME_LENGTH, "address": MAX_ADDRESS_LENGTH},
    }


@lru_cache(maxsize=1)
def restaurant_catalogue():
    return [{"id": p["place_id"], "name": p["name"], "address": p["address"], "lat": p["latitude"], "lon": p["longitude"]}
            for p in sorted(get_restaurants(), key=lambda p: p["name"])]


@app.get("/api/restaurants")
def restaurants():
    return restaurant_catalogue()


@app.get("/api/places")
def places():
    """Charities for the public map: names and positions only."""
    return [{"name": p["name"], "lat": p["lat"], "lon": p["lon"]} for p in CARE_PLACES]


@app.get("/api/charities")
def charities():
    """Charities a new account can belong to."""
    return [{"id": p["place_id"], "name": p["name"], "address": p["address"]} for p in needs.get_beneficiaries()]


# ---------- donations ----------
class DonationIn(BaseModel):
    place_id: str
    food_category: str
    description: str = ""
    meals: int
    deadline: str
    address: str = ""
    confirmed: bool


@app.get("/api/donations")
def donations(request: Request):
    now = datetime.now()
    rows = call(request, database.list_donations)
    return [dict(dict(r), display_status=status_of(r, now), has_photo=photo_path(r["id"]).is_file()) for r in rows]


DONATION_ERRORS = {
    "donation.error.name_required": "اسم المطعم ناقص.",
    "donation.error.name_too_long": "اسم المطعم طويل؛ أقصى حاجة {maximum} حرف.",
    "donation.error.food_type_required": "اكتب نوع الأكل.",
    "donation.error.food_type_too_long": "وصف الأكل طويل؛ أقصى حاجة {maximum} حرف.",
    "donation.error.meals_integer": "عدد الوجبات لازم يكون رقم صحيح.",
    "donation.error.meals_min": "أقل عدد وجبات {minimum}.",
    "donation.error.meals_max": "أكبر عدد وجبات في التبرع الواحد {maximum}.",
    "donation.error.address_required": "عنوان الاستلام ناقص.",
    "donation.error.address_too_long": "العنوان طويل؛ أقصى حاجة {maximum} حرف.",
    "donation.error.deadline_future": "آخر ميعاد استلام لازم يكون بعد دلوقتي.",
    "donation.error.deadline_far": "آخر ميعاد استلام لازم يكون خلال {maximum} أيام من دلوقتي، عشان الأكل ميبوظش.",
}


@app.post("/api/donations")
def add_donation(body: DonationIn, request: Request):
    place = next((p for p in get_restaurants() if p["place_id"] == body.place_id), None)
    if place is None:
        raise HTTPException(400, "اختار مطعم التبرع من القائمة.")
    if body.food_category not in needs.FOOD_TYPES:
        raise HTTPException(400, "اختار نوع الأكل.")
    if body.food_category == "other" and not body.description.strip():
        raise HTTPException(400, "وضّح نوع الأكل في الوصف.")
    if body.confirmed is not True:
        raise HTTPException(400, "راجع موقع الاستلام وبيانات التبرع وأكّدها.")
    place = canonical_pickup(dict(place, kind="restaurant"))
    food_type = body.description.strip() or needs.FOOD_TYPES[body.food_category]
    address = (body.address or place["address"] or place["name"]).strip()
    deadline = parse_local(body.deadline)
    user = call(request, auth.current_user)
    errors = validate_donation(user["display_name"], food_type, body.meals, address, deadline)
    if errors:
        raise HTTPException(400, DONATION_ERRORS.get(errors[0][0], "راجع بيانات التبرع.").format(**errors[0][1]))
    saved = call(request, database.insert_donation_record, place["name"], food_type, body.meals, address, deadline,
                 latitude=place["latitude"], longitude=place["longitude"], pickup_place_id=place["place_id"],
                 pickup_place_name=place["name"], location_source=place["source"], pickup_confirmed=True,
                 food_category=body.food_category)
    if saved is None:
        raise HTTPException(409, "التبرع ده اتسجّل بالفعل من ثواني.")
    return {"id": saved}


@app.get("/api/donations/{donation_id}/recommendations")
def recommendations(donation_id: int, request: Request):
    def run():
        donation = database.get_donation(donation_id)
        all_needs = needs.list_needs()
        where = {n["id"]: (n["latitude"], n["longitude"]) for n in all_needs}
        try:
            ranked = rank_recipients(donation, all_needs)
        except ValueError as error:
            return {"donation": dict(donation, has_photo=photo_path(donation_id).is_file()), "items": [], "reason": str(error)}
        for item in ranked:
            item["urgency_label"] = needs.URGENCY[item["urgency"]]
            item["latitude"], item["longitude"] = where.get(item["need_id"], (None, None))
        donation = dict(donation, has_photo=photo_path(donation_id).is_file())
        return {"donation": donation, "items": ranked[:6], "reason": None if ranked else "مفيش احتياج مناسب دلوقتي."}
    return call(request, run)


# ---------- reservations ----------
class ReserveIn(BaseModel):
    donation_id: int
    need_id: int
    quantity: int
    need_revision: int
    expected_available: int
    food_category: str
    token: str
    confirmed: bool


class TransitionIn(BaseModel):
    action: str
    revision: int
    token: str
    confirmed: bool


def receipt(row):
    row = dict(row)
    row["phase"] = workflow.phase(row)
    row["has_photo"] = photo_path(row["donation_id"]).is_file()
    row.pop("snapshot", None)
    row.pop("request_payload", None)
    return row


@app.get("/api/reservations")
def reservations(request: Request):
    return [receipt(r) for r in call(request, allocations.list_allocations)]


@app.post("/api/reservations")
def reserve(body: ReserveIn, request: Request):
    row = receipt(call(request, allocations.reserve, donation_id=body.donation_id, need_id=body.need_id,
                        quantity=body.quantity, expected_need_revision=body.need_revision,
                        expected_available=body.expected_available, food_category=body.food_category,
                        request_token=body.token, confirmed=body.confirmed))
    notifications.about_reservation(row["id"], "reserved")
    return row


@app.post("/api/reservations/{allocation_id}/transition")
def transition(allocation_id: int, body: TransitionIn, request: Request):
    before = call(request, workflow.get_allocation, allocation_id)
    row = receipt(call(request, workflow.transition, allocation_id=allocation_id, action=body.action,
                       expected_revision=body.revision, request_token=body.token, confirmed=body.confirmed))
    if row["revision"] != before["revision"]:  # a repeated request changes nothing and tells nobody
        notifications.about_reservation(allocation_id, body.action)
    return row


@lru_cache(maxsize=1)
def road_graph():
    return routing_data.load_road_graph()[1]


@app.get("/api/reservations/{allocation_id}/routes")
def routes(allocation_id: int, request: Request):
    row = call(request, workflow.get_allocation, allocation_id)
    if row["status"] == "cancelled":
        raise HTTPException(400, "الحجز ملغي؛ مفيش توصيل مطلوب.")
    snap = json.loads(row["snapshot"])
    origin = (snap["donation"]["latitude"], snap["donation"]["longitude"])
    target = (snap["need"]["latitude"], snap["need"]["longitude"])
    try:
        found = alternative_route_points(road_graph(), origin, target, limit=3)
    except RoutingError as error:
        raise HTTPException(503, str(error)) from None
    return {
        "reservation": receipt(row),
        "origin": origin, "destination": target,
        "routes": [{"distance_m": r["distance_m"], "coordinates": r["coordinates"],
                    "directions": route_directions(r)} for r in found],
    }


# ---------- dashboard ----------
@app.get("/api/summary")
def summary(request: Request):
    def run():
        now = datetime.now()
        user = auth.current_user()
        if user["role"] == "charity":
            mine = allocations.list_allocations()
            own = needs.list_needs()
            return {
                "incoming": sum(r["quantity"] for r in mine if workflow.phase(r) in ("pending", "in_transit")),
                "on_the_way": sum(1 for r in mine if workflow.phase(r) == "in_transit"),
                "delivered": sum(r["quantity"] for r in mine if workflow.phase(r) == "delivered"),
                "still_needed": sum(needs.remaining_need(r) for r in own if needs.effective_status(r, now) == "active"),
                "has_need": bool(own),
            }
        rows = database.list_donations()
        available = [r for r in rows if status_of(r, now) == "available" and r["remaining_quantity"] > 0]
        active = needs.list_active_needs(now)
        mine = allocations.list_allocations()
        return {
            "available_meals": sum(r["remaining_quantity"] for r in available),
            "needed_meals": sum(needs.remaining_need(r) for r in active),
            "donations": len(rows),
            "active_reservations": sum(1 for r in mine if workflow.phase(r) in ("pending", "in_transit")),
            "delivered": sum(r["quantity"] for r in mine if workflow.phase(r) == "delivered"),
        }
    return call(request, run)


# ---------- administration ----------
class NeedIn(BaseModel):
    place_id: str
    address: str
    category: str
    people: int
    meals_requested: int
    urgency: int
    food_types: list[str]
    dietary_notes: str = ""
    needed_by: str
    status: str = "active"
    confirmed: bool
    expected_revision: int | None = None


class ManageIn(BaseModel):
    active: bool
    new_password: str | None = None
    approve: bool = False


class ResetIn(BaseModel):
    digest: str
    confirmation: str


@app.get("/api/needs")
def list_needs(request: Request):
    now = datetime.now()
    return [dict(r, effective_status=needs.effective_status(r, now), remaining=needs.remaining_need(r))
            for r in call(request, needs.list_needs)]


@app.get("/api/beneficiaries")
def beneficiaries(request: Request):
    def run():
        with database.get_connection() as con:
            auth.require_admin(con)
        kinds = {p["name"].strip(): p.get("category", "") for p in CARE_PLACES}
        guess = {"جمعية/جهة أهلية": "جمعية خيرية", "دار أيتام/رعاية": "دار أيتام"}
        rows = needs.get_beneficiaries()
        for row in rows:
            row["category"] = guess.get(kinds.get(row["name"], ""), "")
        return rows
    return call(request, run)


@app.post("/api/needs")
def save_need(body: NeedIn, request: Request):
    data = body.model_dump()
    data["needed_by"] = parse_local(body.needed_by)
    return {"id": call(request, needs.save_need, **data)}


@app.get("/api/admin/restaurants")
def admin_restaurants(request: Request):
    return call(request, auth.list_restaurants)


@app.post("/api/admin/restaurants/{user_id}")
def admin_manage(user_id: int, body: ManageIn, request: Request):
    call(request, auth.manage_restaurant, user_id, active=body.active, new_password=body.new_password or None, approve=body.approve)
    return {"ok": True}


@app.get("/api/admin/reset")
def reset_preview(request: Request):
    return call(request, data_reset.preview)


@app.post("/api/admin/reset")
def reset(body: ResetIn, request: Request):
    result = call(request, data_reset.reset_registered_data, expected_digest=body.digest, confirmation=body.confirmation)
    folder = Path(database.DATA_DIR) / "photos"
    if folder.is_dir():
        for f in folder.glob("*.img"):
            f.unlink(missing_ok=True)
    return result


# ---------- notifications ----------
@app.get("/api/notifications")
def my_notifications(request: Request):
    return call(request, notifications.mine)


@app.post("/api/notifications/read")
def read_notifications(request: Request):
    call(request, notifications.mark_read)
    return {"ok": True}


# ---------- donation photos ----------
PHOTO_MAX = 2_500_000
PHOTO_KINDS = {b"\xff\xd8\xff": "image/jpeg", b"\x89PNG": "image/png", b"RIFF": "image/webp"}


class PhotoIn(BaseModel):
    data: str  # data URL; the page shrinks the picture before sending it


def photo_path(donation_id):
    return Path(database.DATA_DIR) / "photos" / f"{int(donation_id)}.img"


def photo_kind(raw):
    for magic, kind in PHOTO_KINDS.items():
        if raw.startswith(magic) and (kind != "image/webp" or raw[8:12] == b"WEBP"):
            return kind
    return None


def can_see_donation(donation_id):
    """The owner, the administrator, or a charity that has a reservation from it."""
    with database.get_connection() as con:
        user = auth.actor(con)
        if user["role"] == "charity":
            ok = con.execute("""SELECT 1 FROM allocations a JOIN beneficiary_needs n ON n.id=a.need_id
                WHERE a.donation_id=? AND n.place_id=?""", (donation_id, user["place_id"] or "")).fetchone()
            if not ok:
                raise auth.AccessDenied("التبرع غير متاح لهذا الحساب.")
            return
        auth.require_donation(con, donation_id)


@app.post("/api/donations/{donation_id}/photo")
def upload_photo(donation_id: int, body: PhotoIn, request: Request):
    call(request, database.get_donation, donation_id)  # owner or administrator
    try:
        raw = base64.b64decode(body.data.split(",", 1)[-1], validate=True)
    except ValueError:
        raise HTTPException(400, "الصورة مش سليمة.") from None
    if len(raw) > PHOTO_MAX:
        raise HTTPException(400, "الصورة كبيرة؛ اختار صورة أصغر.")
    if photo_kind(raw) is None:
        raise HTTPException(400, "الصورة لازم تكون JPG أو PNG أو WebP.")
    path = photo_path(donation_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw)
    return {"ok": True}


@app.get("/api/donations/{donation_id}/photo")
def get_photo(donation_id: int, request: Request):
    call(request, can_see_donation, donation_id)
    path = photo_path(donation_id)
    if not path.is_file():
        raise HTTPException(404, "مفيش صورة.")
    raw = path.read_bytes()
    return RawResponse(raw, media_type=photo_kind(raw) or "application/octet-stream", headers={"Cache-Control": "private, max-age=3600"})


# ---------- reports ----------
def build_report(month):
    """Numbers for one month (YYYY-MM): what was donated, reserved and delivered, and by whom."""
    try:
        start = datetime.strptime(month, "%Y-%m")
    except (TypeError, ValueError):
        raise ValueError("اختار شهر صحيح.") from None
    end = datetime(start.year + (start.month == 12), start.month % 12 + 1, 1)
    lo, hi = start.strftime(FORMAT), end.strftime(FORMAT)
    with database.get_connection() as con:
        auth.require_admin(con)
        dons = [dict(r) for r in con.execute("SELECT * FROM donations WHERE created_at>=? AND created_at<?", (lo, hi))]
        allocs = [dict(r) for r in con.execute("""SELECT a.*, n.place_name FROM allocations a
            LEFT JOIN beneficiary_needs n ON n.id=a.need_id WHERE a.created_at>=? AND a.created_at<?""", (lo, hi))]
    delivered = [a for a in allocs if workflow.phase(a) == "delivered"]
    def top(rows, key, qty):
        out = {}
        for r in rows:
            out[r[key] or "—"] = out.get(r[key] or "—", 0) + r[qty]
        return sorted(({"name": k, "meals": v} for k, v in out.items()), key=lambda x: -x["meals"])[:10]
    days = {}
    for d in dons:
        day = d["created_at"][:10]
        days[day] = days.get(day, 0) + d["original_quantity"]
    return {
        "month": month,
        "donations": len(dons),
        "meals_donated": sum(d["original_quantity"] for d in dons),
        "meals_reserved": sum(a["quantity"] for a in allocs if workflow.phase(a) != "cancelled"),
        "meals_delivered": sum(a["quantity"] for a in delivered),
        "by_food": top(dons, "food_category", "original_quantity"),
        "top_restaurants": top(dons, "donor_name", "original_quantity"),
        "top_charities": top(delivered, "place_name", "quantity"),
        "by_day": [{"day": k, "meals": v} for k, v in sorted(days.items())],
        "rows": [{"id": d["id"], "created_at": d["created_at"], "restaurant": d["donor_name"], "food": d["food_type"],
                  "category": d.get("food_category") or "", "meals": d["original_quantity"],
                  "left": d["remaining_quantity"], "status": d["status"]} for d in dons],
    }


@app.get("/api/admin/report")
def report(request: Request, month: str):
    return call(request, build_report, month)


@app.get("/api/admin/report.csv")
def report_csv(request: Request, month: str):
    data = call(request, build_report, month)
    buf = io.StringIO()
    buf.write("\ufeff")  # so Excel reads the Arabic correctly
    w = csv.writer(buf)
    w.writerow(["رقم التبرع", "التاريخ", "المطعم", "الأكل", "النوع", "الوجبات", "المتبقي", "الحالة"])
    for r in data["rows"]:
        w.writerow([r["id"], r["created_at"], r["restaurant"], r["food"], needs.FOOD_TYPES.get(r["category"], r["category"]), r["meals"], r["left"], r["status"]])
    w.writerow([])
    w.writerow(["الإجمالي", "", "", "", "", data["meals_donated"], "", ""])
    w.writerow(["وجبات اتحجزت", data["meals_reserved"]])
    w.writerow(["وجبات اتسلّمت", data["meals_delivered"]])
    return RawResponse(buf.getvalue().encode("utf-8"), media_type="text/csv; charset=utf-8",
                       headers={"Content-Disposition": f'attachment; filename="savebite-{month}.csv"'})


# ---------- the site ----------
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}")
    def site(path: str):
        if path.startswith("api/"):
            raise HTTPException(404)
        file = (DIST / path).resolve()
        if path and file.is_file() and DIST in file.parents:
            return FileResponse(file)
        return FileResponse(DIST / "index.html")
