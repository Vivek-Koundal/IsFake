# IsFake — Forensic Newsroom Workbench

Hackathon prototype for PS-HN-01: AI-assisted review of claims, sourcing, tone, and missing context. Results use risk categories and explicit uncertainty notes; they are not binary truth verdicts.

## Run locally

1. In `backend`, create and activate a Python virtual environment, then install dependencies:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   Copy-Item .env.example .env
   ```

2. Add an NVIDIA API key to `backend/.env` to enable live model stages. Without one, the app uses deterministic heuristics and cached sample analyses. `FACT_CHECK_API` (also accepted as `GOOGLE_FACT_CHECK_API_KEY`) enables Google Fact Check lookups; `TAVILY_API_KEY` enables trusted-source evidence search. Start the API from the `backend` directory:

   ```powershell
   uvicorn main:app --reload
   ```

3. In a separate terminal, install and start the frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   Open `http://localhost:5173`. The development server proxies `/api` requests to `http://localhost:8000`.

4. Configure Google sign-in for Firebase Authentication:

   - In Firebase Console, enable **Authentication → Sign-in method → Google**.
   - Copy `frontend/.env.example` to `frontend/.env.local` and fill in the Web App's Firebase configuration values.
   - Open the app at `http://localhost:5173`. If Firebase reports an unauthorized domain, add `localhost` under **Authentication → Settings → Authorized domains**, then retry.

   Firebase Web App configuration belongs in the Vite frontend environment (`VITE_FIREBASE_*`); do not put Firebase service-account private keys in the frontend.

## Deploy both services on Vercel

The root `vercel.json` config uses Vercel Services to build the `frontend/` and `backend/` folders as separate services in one Vercel project and route them through one deployment URL. Requests under `/api/` go to FastAPI; all other paths go to the Vite frontend.

1. Import this repository into Vercel and keep the project root set to the repository root (`.`), not either subfolder. The configuration uses Vercel Services, which is currently a beta feature.
2. Add the `VITE_FIREBASE_*` values from `frontend/.env.example` to Vercel for the frontend build.
3. Add backend variables such as `NVIDIA_API_KEY`, `FACT_CHECK_API`, and `TAVILY_API_KEY` to Vercel's environment settings. Keep these values in Vercel; do not commit local `.env` files. Leave `DATABASE_PATH` unset to use the temporary Vercel path.
4. Deploy. The frontend calls `/api/...` on the same origin, so no separate backend URL is needed.

Vercel's function filesystem is temporary. When `VERCEL` is set, IsFake writes SQLite data to `/tmp/isfake-history.db` so requests can run, but analysis history and cache are not durable across function instances or deployments. Persistent production history requires migrating the SQLite storage to a managed database.

## Notes

- Configure `NVIDIA_API_KEY`, `NVIDIA_MODEL`, and `NIM_TIMEOUT_SECONDS` in `backend/.env`. The default is `nvidia/nemotron-3-ultra-550b-a55b`; the previously configured Llama 3.1 Nemotron Ultra model reached end of life and returns HTTP 410. Set `ENABLE_VERIFIER=true` to run the optional second-pass model review.
- The dashboard is gated by Firebase Google authentication. Analysis API requests continue to use the FastAPI service; without an NVIDIA key, it returns the deterministic heuristic/cached fallback.
- Submissions can be pasted text, public article URLs, or images. URL fetching blocks local/private addresses; image text is extracted as English in the browser with Tesseract.js, and only the extracted text is sent to the API.
- Runs follow input normalization, language detection, claim extraction, seven-day claim-cache lookup, Google Fact Check lookup, trusted-source retrieval, claim judging, optional verification, and aggregation. Exact quotes are validated against the normalized submission.
- Google Fact Check API and Tavily credentials are optional. Without them, the response clearly notes missing retrieval and still provides Google Fact Check Explorer plus Reuters Fact Check, Alt News, and Snopes search links.
- SQLite stores each run, per-claim cache entries, pipeline timings, model token usage, and an estimated cost when token-rate settings are supplied. Override the database location with `DATABASE_PATH`.
- The app reports risk categories, certainty, and uncertainty—not binary verdicts. Check original sources and evidence before drawing conclusions.
