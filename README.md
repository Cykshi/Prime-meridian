# Prime Meridian

An interactive 3D Earth and space exploration web app built with Three.js, CesiumJS, React, and Express. Explore deep-time Earth history, live atmospheric hazards, orbital mechanics, and relativistic space objects in one place.

**Live Demo:** [prime-meridian-cyan.vercel.app](https://prime-meridian-cyan.vercel.app/)

![Prime Meridian Overview](docs/screenshots/overview.png)

## What's Inside

- **Overview:** Quick-launch hub with live mini physics simulations, deep-linked modules, and an aggregated science/discovery feed.
- **Earth Through Time (CesiumJS):** Interactive 3D globes spanning Prehistoric Earth (Chicxulub impact, fossil sites, geological eras), Ancient Earth (historical civilizations, trade routes, monuments), and Modern Earth.
- **Atmosphere & Live Hazards:** Real-time wildfires, storms, and natural events pulled from NASA EONET and USGS feeds.
- **Solar System & Mission Replays (Three.js):** Real-time and historical J2000 planetary positions, Kopparapu habitable zone ("Green Belt") overlays, and spacecraft mission replays like Mangalyaan.
- **Outer Space:** Deep-space objects including Sagittarius A* with live Schwarzschild gravitational time dilation readouts.
- **Live Sky:** Interactive sky view synced to the ephemeris date scrubber.

## Screenshots

| Outer Space & Sagittarius A* | Prehistoric Earth (150 Ma · Late Jurassic) |
| :---: | :---: |
| ![Outer Space & Sagittarius A*](docs/screenshots/outer-space.jpg) | ![Prehistoric Earth](docs/screenshots/earth-globes.jpg) |

| Live Sky Observatory |
| :---: |
| ![Live Sky Observatory](docs/screenshots/live-sky.jpg) |

## Physics & Data

- **Orbital Mechanics:** Vis-Viva equation ($v = \sqrt{\mu(2/r - 1/a)}$) and Keplerian solvers for planetary and spacecraft trajectories.
- **Relativity:** Schwarzschild radius and gravitational time dilation calculations for black hole flybys.
- **Habitable Zones:** Kopparapu conservative and optimistic habitable zone boundaries scaled by stellar luminosity.
- **Live Feeds:** NASA EONET, USGS, and server-side cached discovery feeds served via `/api/v1`.

## Tech Stack

- **Frontend:** React, Vite, Three.js, CesiumJS, Tailwind CSS
- **Backend:** Node.js, Express
- **Deployment:** Vercel Services (monorepo with `/api/*` routed to Express and `/*` routed to Vite SPA)

## Running Locally

1. **Clone the repo:**
   ```bash
   git clone https://github.com/Cykshi/Prime-meridian.git
   cd Prime-meridian
   ```

2. **Install dependencies:**
   ```bash
   npm --prefix frontend install
   npm --prefix backend install
   ```

3. **Set up environment variables:**
   Copy the `.env.example` files in `frontend/` and `backend/` (if present) to `.env` and fill in any required keys (e.g., `VITE_CESIUM_ION_TOKEN`).

4. **Start the dev servers:**
   ```bash
   # Terminal 1 - Backend (runs on port 5000)
   npm --prefix backend run dev

   # Terminal 2 - Frontend (runs on port 5173)
   npm --prefix frontend run dev
   ```

   Or run both services together using Vercel CLI:
   ```bash
   vercel dev
   ```
