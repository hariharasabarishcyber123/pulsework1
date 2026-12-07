# PulseWork AI

## Backend

```powershell
cd pulseworks-backend
npm install
npm run dev
```

Copy `.env.example` to `.env` and configure `MONGO_URI`, `JWT_SECRET`, `BCRYPT_COST`, `CORS_ORIGINS`, optional Cloudinary credentials, and optional `GEMINI_API_KEY`. Generate `JWT_SECRET` with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`; it must be a unique random value of at least 32 bytes. Never commit `.env`.

The API runs at `http://localhost:5000/api`. `/api/health` and `/api/health/dependencies` expose local dependency status.

Use `npm run seed` only in a development database. Production seeding is blocked unless `ALLOW_SEED=true` is explicitly set.

## Frontend

```powershell
cd pulseworks-ai
npm install
npm run dev
```

Set `VITE_API_URL` in an optional `.env` file if the API is not at `http://localhost:5000/api`.

## Gemini

Set `GEMINI_API_KEY` in `pulseworks-backend/.env`. `GEMINI_MODEL` defaults to `gemini-3.5-flash`; `GEMINI_FALLBACK_MODEL` defaults to `gemini-3.8-flash` and is tried when the primary model is busy or unreachable. Each model attempt has a bounded timeout.
Restart the backend after changing environment variables. Gemini remains unavailable until a valid key is configured.

```powershell
npm run build
```

## Roles and data

- New accounts are `user` accounts.
- JWT bearer tokens are HS256-signed, expire after 15 minutes, and are checked against the active account and its current role on each protected request. Logout revokes the current token.
- Admins can manage employees and other users' roles/status. Self-service account access is limited to the signed-in user's profile.
- Users can view and update tasks they created or are assigned; only task creators and admins can edit task details, and only admins can assign employees.
- Users create unassigned tasks. Admins can assign active employee records linked to active user accounts.
- Task and profile uploads are limited to supported image types and 5 MB.
- Gemini and Cloudinary are optional. AI plans are drafts and are persisted only after the user explicitly approves and saves tasks.
