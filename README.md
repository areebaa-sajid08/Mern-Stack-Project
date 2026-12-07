# Sahulat Services Platform

Sahulat is a role-based services marketplace that connects customers with local service providers. Customers can find services, request bookings, pay from a wallet, and follow booking updates. Providers can submit verification documents and manage their services and jobs. Administrators review providers, manage categories and wallet credits, and monitor platform activity.

## Features by role

- **Customer:** browse categories and verified providers, request and cancel eligible bookings, pay from a wallet, view booking history and receipts, chat with the assigned provider, and receive notifications.
- **Provider:** submit verification documents, edit a profile, publish and manage services after verification, advance assigned bookings through the service lifecycle, and chat with customers.
- **Administrator:** review provider applications, create categories, credit wallets, inspect bookings with filters, and view platform and category/area statistics.
- **Interface:** persistent light/dark themes and an English/Urdu toggle for primary navigation and marketplace labels.

Booking status flow: `pending` → `confirmed` → `on_the_way` → `in_progress` → `completed`. Providers can reject pending requests. Customers can cancel pending or confirmed bookings; administrators have broader cancellation permissions.

## Technology

- **Frontend:** React 19, Vite, Tailwind CSS 4, React Router, Axios (`apiRequest`), React Context for auth, React Hook Form, GSAP, and Socket.IO Client.
- **Backend:** Node.js, Express 5, Mongoose, MongoDB, JWT, Socket.IO, Multer, and ImageKit's Node SDK.
- **File storage:** ImageKit is used for provider verification documents. Uploads are limited to PDF/JPEG/PNG files, up to 5 MB each and five files per request.
- **Realtime:** Socket.IO delivers booking and notification events to authenticated `user:<id>` rooms.

The frontend currently uses Axios rather than native `fetch`; auth state is managed with React Context rather than Redux.

## Local setup

### Requirements

- Node.js 20+
- MongoDB. Wallet payments and refunds use transactions, so use a replica set (MongoDB Atlas works).
- An ImageKit private key to enable provider verification-document uploads.

### Backend

```powershell
cd Backend
npm install
Copy-Item .env.example .env
```

Set the backend variables in `Backend/.env`:

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP and Socket.IO server port; defaults to `3000`. |
| `MONGODB_URI` | MongoDB connection string. `MONGO_URI` is also accepted. |
| `JWT_SECRET` | Random secret of at least 32 characters. |
| `JWT_EXPIRES_IN` | JWT lifetime, for example `7d`. |
| `CORS_ORIGINS` | Comma-separated list of trusted frontend origins. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Credentials for the separate `npm run seed:admin` command. |
| `ADMIN_INVITE_CODE` | Private code required for public admin registration. |
| `IMAGEKIT_PRIVATE_KEY` | Enables ImageKit document uploads; leave unset only if uploads are not needed. |

Seed the demo dataset (includes a demo administrator), then start the server:

```powershell
npm run seed:demo
npm start
```

Other useful commands:

```powershell
npm run seed                 # Upsert the standard service categories
npm run seed:admin           # Create the configured first administrator
npm run backfill:booking-fields  # One-time snapshot migration for existing bookings
npm run backfill:public-tracking-tokens  # Assign public tracking tokens to existing bookings
npm test
```

The demo seed is safe to rerun: users, categories, services, bookings, wallet, and payment are upserted. It refuses to run with `NODE_ENV=production`; use it only with a development/demo database. The backfill commands are separate and safe to rerun; the booking-fields command derives missing snapshots from each booking's currently linked service, and the tracking-token command assigns tokens only to bookings that do not already have one.

### Frontend

In another terminal:

```powershell
cd Frontend
npm install
Copy-Item .env.example .env
```

Set `VITE_API_URL` in `Frontend/.env` to the backend API base including `/api/v1` (local default: `http://localhost:3000/api/v1`), then run:

```powershell
npm run dev
npm run lint
npm run build
```

Vite prints the local frontend URL, normally `http://localhost:5173`.

## Demo logins

These credentials are **demo only** and must not be used for real accounts or deployed environments:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@sahulat.test` | `SahulatDemo2026!` (**demo only**) |
| Customer | `customer@sahulat.test` | `SahulatDemo2026!` (**demo only**) |
| Verified provider | `provider@sahulat.test` | `SahulatDemo2026!` (**demo only**) |
| Pending provider | `pending.provider@sahulat.test` | `SahulatDemo2026!` (**demo only**) |

The demo customer and each of the 25 imported customers receive a PKR 20,000 wallet balance. The seed retains five curated demo bookings and imports up to 150 bookings whose customer and provider are both in the selected sample; the included CSV data currently yields 56 eligible bookings. Payments for completed bookings are imported only from non-fraud rows. Imported customer accounts use their CSV email, while imported providers use `provider<id>@sahulat.test`; all seeded accounts use the demo-only password above.

## API

All application endpoints are under `/api/v1`. Authentication uses an HTTP-only cookie or `Authorization: Bearer <JWT>`. See the importable [Postman collection](./docs/postman_collection.json) and [environment](./docs/postman_environment.json) for example requests.

| Method | Path | Access |
| --- | --- | --- |
| `POST` | `/auth/register` | Public; admin registration also requires `inviteCode` |
| `POST` | `/auth/login` | Public; rate limited |
| `POST` | `/auth/logout` | Public |
| `GET` | `/auth/me` | Signed in |
| `GET` | `/categories` | Public |
| `GET` | `/track/:token` | Public; limited booking status details; 60 requests per IP per 15 minutes |
| `POST` | `/categories` | Admin |
| `GET` | `/services` | Public; supports `category`, `provider`, `search` |
| `GET` | `/services/:id` | Public |
| `POST` | `/services` | Verified provider |
| `PATCH`, `DELETE` | `/services/:id` | Provider; own service |
| `GET` | `/providers` | Public; verified providers |
| `GET` | `/providers/:id` | Public; verified provider |
| `GET` | `/providers/pending` | Admin |
| `PATCH` | `/providers/me` | Provider |
| `POST` | `/providers/me/verification-documents` | Provider; multipart field `documents` |
| `PATCH` | `/providers/:id/verify` | Admin |
| `GET` | `/bookings` | Customer, provider, or admin; returns owned bookings except admin |
| `POST` | `/bookings` | Customer |
| `GET` | `/bookings/:id` | Booking customer/provider or admin |
| `GET` | `/bookings/:id/messages` | Booking customer/provider or admin; paginated history |
| `POST` | `/bookings/:id/messages` | Booking customer/provider; active bookings only, max 500 characters |
| `PATCH` | `/bookings/:id/messages/read` | Booking customer/provider; mark the other participant's messages read |
| `GET` | `/bookings/:id/receipt` | Booking customer/provider or admin; paid/refunded bookings |
| `PATCH` | `/bookings/:id/status` | Customer, provider, or admin; transition and ownership rules apply; providers can complete only on the booking date (Asia/Karachi) |
| `GET` | `/bookings/admin/all` | Admin; `status`, `provider`, `category`, `area`, `q`, `from`, `to`, `page`, `limit` |
| `GET` | `/wallet` | Customer |
| `POST` | `/wallet/topup` | Customer; simulated PKR 100–50,000 top-up; requires `Idempotency-Key` |
| `POST` | `/bookings/:id/pay` | Customer; requires `Idempotency-Key` |
| `GET` | `/notifications` | Signed in |
| `PATCH` | `/notifications/read-all` | Signed in |
| `PATCH` | `/notifications/:id/read` | Signed in |
| `GET` | `/admin/stats` | Admin |
| `POST` | `/admin/wallets/credit` | Admin; requires `userId`, `amount`, and `Idempotency-Key` |
| `GET` | `/api/health` | Public; outside `/api/v1` |

Admin booking filters return `{ bookings, pagination: { page, limit, total, totalPages } }`. Category filters use category slugs; area filters use the booking's snapshotted service location.

## Realtime events

Socket.IO authenticates with `auth: { token }` (or the existing authenticated session cookie) and joins the corresponding `user:<id>` room.

| Event | Recipient | Payload/use |
| --- | --- | --- |
| `booking:new` | Provider | Short summary of a new request |
| `booking:status` | Booking customer and provider | Booking ID/number, status, payment status, and change time |
| `chat:message` | Other booking participant | New text message; only sent to the other participant |
| `notification:new` | Notification recipient | Newly stored notification |

See [architecture.md](./docs/architecture.md) for request flow, rooms, and the lifecycle diagram, or view the [SVG export](./docs/architecture.svg).

## Security and payments

- Helmet security headers, a CORS origin allowlist, JSON body limits, and a login rate limit (10 attempts per 15 minutes).
- Passwords are hashed with bcrypt. JWTs are verified server-side; HTTP-only cookies and role guards protect private routes. Booking reads and status changes enforce ownership.
- Provider uploads are size-limited and checked for PDF/JPEG/PNG content before uploading to ImageKit. Keep secrets in environment variables and never commit `.env` files.
- Booking status history is initialized and appended through Mongoose hooks; direct status/history updates are rejected.
- Booking messages are restricted to the customer and assigned provider, capped at 500 characters, and rate-limited to 20 sends per minute per user. Admins can read but cannot post; message content is rendered as plain text.
- Payment, wallet-credit, and simulated wallet top-up requests require an idempotency key. A unique database index prevents duplicate customer/key transactions. Simulated top-ups collect no card or bank details and credit the wallet with a transaction record in a MongoDB transaction. Booking wallet debits, payment creation, and booking payment-status changes run in a MongoDB transaction; refunds also use a transaction. Use a transaction-capable MongoDB deployment.

## Deployment

- **Backend:** deploy to Railway or Render using a persistent Node.js service. The API and Socket.IO share the same HTTP server; do not deploy this backend as a Vercel serverless function. Configure MongoDB, `JWT_SECRET`, `CORS_ORIGINS`, and `IMAGEKIT_PRIVATE_KEY` in the host's environment.
- **Frontend:** deploy the Vite app to Vercel. Set `VITE_API_URL` in the Vercel project's Environment Variables to `https://enthusiastic-celebration-production-ebd3d082.up.railway.app/api/v1`, then redeploy. Never set this to `localhost`; from a visitor's browser, localhost means that visitor's own device. The backend allows `https://mern-stack-project-jjbf.vercel.app` for HTTP and Socket.IO CORS.
- Configure MongoDB Atlas (or another replica-set deployment) for wallet transactions. Ensure the backend host supports WebSocket connections and forwards its assigned `PORT`.
- Receipt tracking QR codes are rendered as SVG using [`qrcode.react`](https://www.npmjs.com/package/qrcode.react).

## AI tools used

> [Fill in the AI tools used for this project.]

## Known limitations

> [Fill in project limitations and follow-up work.]
