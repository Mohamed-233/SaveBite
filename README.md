<p align="center">
  <img src="docs/screenshots/hero.jpg" alt="SaveBite: a delivery route on the 3D map of Nasr City, next to a donation and its recommended charities" width="100%">
</p>

<h1 align="center">SaveBite</h1>

<p align="center">
  <b>Surplus restaurant food, delivered to the charities that need it today.</b><br>
  A food-rescue platform for Nasr City, Cairo: restaurants post leftover meals, charities post their needs,<br>
  SaveBite ranks who should receive each donation and plans the drive with a hand-written A* on real streets.
</p>

<p align="center">
  <a href="https://github.com/Mohamed-233/SaveBite/actions/workflows/tests.yml"><img src="https://github.com/Mohamed-233/SaveBite/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white" alt="Python 3.12">
  <img src="https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white" alt="Three.js">
  <img src="https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white" alt="Docker ready">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green" alt="License: MIT"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#deploy-online">Deploy</a> ·
  <a href="#project-structure">Structure</a>
</p>

---

## Why SaveBite?

Restaurants throw away cooked food every night while care homes and charities a few streets away are short of meals. SaveBite connects the two in the same day:

1. A **restaurant** posts what is left, how many meals, and until when it can be picked up.
2. **Charities** keep their real needs up to date: people served, meals, urgency, food types and deadline.
3. SaveBite **ranks the eligible charities** with a transparent score and proposes a quantity.
4. The restaurant **reserves** meals for a charity, gets **three alternative routes** with turn-by-turn directions, and follows the delivery until it is handed over.

## Features

| | |
| --- | --- |
| **Three roles** | Administrator, restaurant and charity accounts. New accounts wait for admin approval; everyone sees only their own records. |
| **Donations** | Pick the branch from 1,292 Nasr City restaurants, food category, meals, deadline and an optional photo. |
| **Needs** | Charities and care homes publish people served, meals, urgency, accepted food types and a deadline. |
| **Explainable ranking** | Every recommendation shows its score (0–100) and why: urgency, time left, people, unmet meals, distance. |
| **Atomic reservations** | Donation balance and charity need change together in one transaction, with replay-safe request tokens. |
| **A\* routing** | Hand-written A* on a cached OpenStreetMap road graph, respecting one-way streets, access and turn restrictions. |
| **Route view** | Three alternative routes, turn-by-turn directions in Arabic and a playback of the drive on the 3D map. |
| **Delivery lifecycle** | Reserved → on the way → delivered (or cancelled, which restores quantities exactly once). |
| **3D city** | The landing page and maps render Nasr City's buildings and streets with Three.js. |
| **Admin tools** | Needs management, account approval, reports with CSV export, and a data reset that backs up the database first. |
| **Notifications** | An in-site bell for new reservations, approvals and status changes. |
| **Security** | Hashed passwords, HTTP-only session cookies, request throttling and a custom header against cross-site requests. |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/01-landing.jpg" alt="Landing page with the 3D map of Nasr City"><p align="center"><sub><b>Landing</b>: a scroll story over the 3D city</sub></p></td>
    <td width="50%"><img src="docs/screenshots/02-dashboard.jpg" alt="Restaurant dashboard with live counters and the city map"><p align="center"><sub><b>Dashboard</b>: live counters and open donations on the map</sub></p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/03-new-donation.jpg" alt="New donation form with the restaurant picker"><p align="center"><sub><b>New donation</b>: three short steps</sub></p></td>
    <td><img src="docs/screenshots/04-recommendations.jpg" alt="Donation page with ranked charities"><p align="center"><sub><b>Recommendations</b>: ranked charities with their score</sub></p></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/05-route.jpg" alt="Route view with alternative routes and directions"><p align="center"><sub><b>Route</b>: A* alternatives, directions and playback</sub></p></td>
    <td><img src="docs/screenshots/06-admin.jpg" alt="Admin dashboard with charity needs"><p align="center"><sub><b>Admin</b>: needs, accounts, reports and data</sub></p></td>
  </tr>
</table>

<sub>Screenshots were taken on a local copy filled with demo data.</sub>

## Quick start

### Requirements

| Tool | Version | Needed for |
| --- | --- | --- |
| [Python](https://www.python.org/downloads/) | 3.12 recommended (3.10+) | the server |
| [Node.js](https://nodejs.org/) | 20+ | **optional**, only to rebuild the site; `web/dist` ships ready-built |
| Git | any | optional, you can download the ZIP instead |

### 1. Get the code

```bash
git clone https://github.com/Mohamed-233/SaveBite.git
cd SaveBite
```

Or click **Code → Download ZIP** on this page and extract it.

### 2. Run it

**Windows:** double-click **`RUN_SAVEBITE.bat`**.

It creates a virtual environment, installs the packages, asks you to create the first administrator, and opens <http://127.0.0.1:8000>.

**macOS / Linux / any terminal:**

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python setup_admin.py --ensure     # creates the first administrator
uvicorn api:app --host 127.0.0.1 --port 8000
```

Then open <http://127.0.0.1:8000>.

### 3. Create the administrator

On the first run you are asked for:

| Prompt | What to type |
| --- | --- |
| `Admin username` | 3–50 characters: English letters, digits, `.` `_` `-` |
| `Display name` | the name shown in the app |
| `Password` | 12–128 characters. **Nothing appears while you type, that is normal.** |

There is no default password. To reset it later, run `SETUP_ADMIN.bat` (or `python setup_admin.py`) with the same username.

### 4. Try the full flow

The interface is in Arabic; the steps below give the English meaning of each screen.

1. Sign in as the **administrator** and add a charity need (**Admin → Charity needs**).
2. Sign out, click **Register a restaurant**, then approve the new account from **Admin → Accounts**.
3. Sign in as the restaurant, click **New donation**, choose the branch and save.
4. Open the donation, pick a recommended charity and **reserve**.
5. Open the reservation to see the routes, then mark it **on the way** and **delivered**.

Each copy starts with its own empty database in `data/`; nothing is shared with other installs.

## How it works

### Architecture

```text
 React + Vite + Tailwind (web/)          FastAPI (api.py)                      SQLite (data/savebite.db)
 ┌────────────────────────────┐   JSON   ┌──────────────────────────────┐   ┌──────────────────────────┐
 │ Landing · Dashboard · Maps │ ───────▶ │ auth · donations · needs     │ ─▶│ users, donations, needs, │
 │ Three.js 3D city           │ ◀─────── │ priority ranking · workflow  │   │ allocations, notifications│
 └────────────────────────────┘          │ A* routing on cached OSM     │   └──────────────────────────┘
                                         └──────────────────────────────┘
                                                       │
                                     data/nasr_city_roads_v1.json.gz (road snapshot)
```

The FastAPI app serves both the JSON API (`/api/...`) and the built site from `web/dist`, so one process is all you run.

### 1. Who should receive the food? (ranking)

A need is eligible only if it is active, not expired, inside the service area and accepts the donation's food type. Eligible needs are then scored out of 100:

| Factor | Max points |
| --- | ---: |
| Urgency | 50 |
| Time left before the charity's deadline | 20 |
| People served | 15 |
| Meals still needed | 10 |
| Straight-line proximity | 5 |

The proposed quantity is the smaller of the meals available and the meals still needed. This is a **transparent rule-based score, not a trained model**, so every number on the screen can be explained.

### 2. How should the driver go? (A*)

- **Graph:** a directed graph built from a cached OpenStreetMap snapshot of Nasr City, keeping only drivable roads and honouring one-way streets, access tags and turn restrictions.
- **g(n):** road distance travelled so far, in metres.
- **h(n):** great-circle distance to the destination. Every edge weighs at least the straight-line distance between its nodes, so the heuristic is **admissible and consistent** and A* returns the shortest route.
- **Alternatives:** Yen's K-shortest loopless paths algorithm finds two more routes; every spur path is searched with the same A* and turn rules, giving three options shortest-first.
- **Directions:** consecutive edges on the same street are merged into readable Arabic steps.

`verify_astar.py` checks the implementation offline: 400 random cases against an independent Dijkstra, plus turn-restriction, alternative-route and direction tests.

### 3. Reservations and delivery

Reserving checks both balances, writes the receipt and updates the donation and the need **in one SQLite transaction**. A repeated request with the same token returns the first receipt instead of reserving twice. Cancelling restores the quantities once; a delivered reservation cannot be cancelled.

## Tests

```bash
python -m unittest discover -s tests -v   # accounts, permissions, reservations, API
python verify_astar.py                    # 400 A* cases against Dijkstra
```

Both run on every push in [GitHub Actions](https://github.com/Mohamed-233/SaveBite/actions/workflows/tests.yml).

## Deploy online

The repository ships a `Dockerfile` (builds the site, then serves it with the API) and a `render.yaml` blueprint.

**Render (render.com)**

1. Fork or push this repository to your GitHub account.
2. In Render choose **New → Blueprint** and select the repository; it reads `render.yaml`.
3. Set `SAVEBITE_ADMIN_USER` and `SAVEBITE_ADMIN_PASSWORD` (12+ characters). The first admin is created from them on the first start.
4. The database and photos live on the attached disk at `/var/data`, so they survive restarts.

**Any Docker host**

```bash
docker build -t savebite .
docker run -p 8000:8000 -v savebite-data:/var/data \
  -e SAVEBITE_ADMIN_USER=admin -e SAVEBITE_ADMIN_PASSWORD='choose-a-long-password' savebite
```

Serve it over HTTPS in production: the session cookie is marked secure behind an HTTPS proxy.

## Rebuild the site (optional)

```bash
cd web
npm install
npm run dev     # live development at http://localhost:5173 (start the API on port 8000 first)
npm run build   # writes web/dist, which the API serves
```

## Project structure

```text
SaveBite/
├── api.py                  FastAPI app: JSON API + serves web/dist
├── auth.py                 accounts, roles, approval, sessions, throttling
├── database.py             SQLite connection and donations
├── beneficiary_needs.py    charity catalogue and needs
├── priority.py             explainable 0–100 ranking
├── allocations.py          atomic reservations
├── workflow.py             delivery lifecycle (reserved → on the way → delivered)
├── notifications.py        in-site notifications
├── astar_routing.py        hand-written A*, alternatives, directions
├── routing_data.py         loads the cached Nasr City road graph
├── locations.py            restaurant catalogue and pickup points
├── validation.py           input validation
├── data_reset.py           admin reset with automatic backup
├── setup_admin.py          creates or resets the administrator
├── verify_astar.py         offline A* verification
├── tests/                  unit and API tests
├── web/                    React 19 + Vite + Tailwind + Three.js site (web/dist is pre-built)
├── data/                   road snapshot (the database is created here on first run)
├── Dockerfile · render.yaml
└── RUN_SAVEBITE.bat · SETUP_ADMIN.bat
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `py` is not recognised | Install Python from python.org and tick **Add python.exe to PATH**, or use the terminal steps with `python`. |
| Port 8000 is busy | Run `uvicorn api:app --port 8010` and open that port instead. |
| A new account cannot sign in | It is waiting for approval: sign in as the admin and approve it under **Accounts**. |
| Forgot the admin password | Run `SETUP_ADMIN.bat` (or `python setup_admin.py`) with the same username. |
| The page is blank after editing `web/src` | Rebuild with `cd web && npm run build`. |

## Map data

Street and place data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available under the Open Database License. Routes are computed from a cached snapshot and are a planning aid, not a guarantee of current road conditions.

## License

[MIT](LICENSE) © Mohamed Ahmed Fawzy
