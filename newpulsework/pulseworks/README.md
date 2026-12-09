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

Socket.IO is served on the backend's HTTP origin. Authenticated browser connections use the `pw_token` cookie and are joined only to teams where the account is a member or manager. Public signup creates a pending account request; administrators receive a live notification and can approve or reject it under User Accounts. Approved users receive a persistent website notification and future relevant app activity notifications live. Team activity notifications are scoped to that team and its members, and are also delivered to active admins.

Public registration returns a pending-approval message without creating a login session. Admins can review requests in the website or with `PATCH /api/admin/users/:id/approval` and `{ "status": "approved" }` / `{ "status": "rejected" }`. The approval decision is stored as a notification for the user to see after approved login; a pending or rejected account cannot authenticate.

Team members can manage projects through `GET/POST /api/projects` and `GET/PATCH/PUT/DELETE /api/projects/:id`. Project creation requires `teamId`, `name`, `description`, `startDate`, and `endDate`. Task comments are added with `POST /api/tasks/:id/comments`. To notify a team about a document upload, include `teamId` in the multipart `POST /api/uploads` request; uploads without a team remain private to their owner.

Notification history is available from `GET /api/notifications`; mark one read with `PATCH /api/notifications/:id/read` and clear the signed-in user's history with `DELETE /api/notifications`.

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

- Public signups are pending employee accounts and cannot log in until an administrator approves them. Admin-created accounts retain the current immediate-activation behavior.
- JWT bearer tokens are HS256-signed, expire after 15 minutes, and are checked against the active account and its current role on each protected request. Logout revokes the current token.
- Admins can manage employees and other users' roles/status. Self-service account access is limited to the signed-in user's profile.
- Admins can list all teams. Other users can only list teams they manage or belong to; team managers can review membership requests and manage members only for teams they lead.
- Team members can view tasks in their teams. Creators and admins can edit task details and assign active employees from that same team; assignees can update task status.
- Task comments, task changes, team changes, project changes, profile-photo changes, and team-scoped file uploads notify the acting user, affected users/team members, and active admins after the database operation succeeds.
- Task/profile images are limited to supported image types and 5 MB. Team documents accept PDF, PNG, JPG, or WEBP up to 5 MB.
- Gemini and Cloudinary are optional. AI plans are drafts and are persisted only after the user explicitly approves and saves tasks.
