# Sahulat Services Platform API

Express and MongoDB backend for the Sahulat services marketplace. The API is versioned under `/api/v1`; legacy clinic endpoints and appointment code have been removed. Existing MongoDB collections are not deleted automatically.

## Setup

1. Install Node.js 20 or later and MongoDB.
2. From this directory, run `npm install`.
3. Copy `.env.example` to `.env` and configure `MONGODB_URI` (or `MONGO_URI`), a random `JWT_SECRET` of at least 32 characters, and the admin credentials.
4. Create the first admin with `npm run seed:admin` and default service categories with `npm run seed`. For a disposable local dataset, use `npm run seed:demo` instead; it imports the CSV subset in `data/`, upserts sample records on reruns, and refuses to run with `NODE_ENV=production`.
5. Set `IMAGEKIT_PRIVATE_KEY` to enable provider verification-document uploads.
6. For existing data, run `npm run backfill:booking-fields` once to snapshot each booking's current service category and area.
7. Start the API with `npm start`. It listens on port 3000 by default.

For same-site browser deployments, send requests with credentials enabled. Cookies use `SameSite=Lax`; cross-site clients can use the returned JWT as a bearer token. The hosted frontend origin is allowlisted by default. `CORS_ORIGINS` can add other trusted origins as a comma-separated list.

### Deployment

Deploy the backend to a persistent Node.js host such as Railway or Render. The REST API and Socket.IO share one HTTP server, so do not deploy this backend as a Vercel serverless function. Configure `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGINS`, and `IMAGEKIT_PRIVATE_KEY` in the host environment. Use a transaction-capable MongoDB deployment (for example, Atlas) for wallet payments and refunds.

## API

### Sahulat API (`/api/v1`)

Public registration creates a `customer` by default. Customers and providers can self-register; provider accounts start pending verification and cannot publish services or receive bookings until approved. Admin registration requires the private `ADMIN_INVITE_CODE`; provision the initial administrator using `npm run seed:admin`. Authentication accepts an HTTP-only cookie or `Authorization: Bearer <token>`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/register` | Public | Register a customer/provider, or an admin with `inviteCode` |
| POST | `/api/v1/auth/login` | Public | Log in (rate limited) |
| POST | `/api/v1/auth/logout` | Public | Clear the login cookie |
| GET | `/api/v1/auth/me` | Signed in | Return the current profile |
| GET/POST | `/api/v1/categories` | Public/Admin | List active categories / create a category |
| GET | `/api/v1/services` | Public | Search active verified-provider services; optional `category`, `provider`, `search` |
| GET | `/api/v1/services/:id` | Public | View a service |
| POST/PATCH/DELETE | `/api/v1/services` and `/api/v1/services/:id` | Verified provider | Manage own services |
| GET | `/api/v1/providers` and `/api/v1/providers/:id` | Public | List/view verified providers |
| PATCH | `/api/v1/providers/me` | Provider | Update own profile |
| POST | `/api/v1/providers/me/verification-documents` | Provider | Upload up to five PDF/JPEG/PNG files (`documents`) to ImageKit |
| GET | `/api/v1/providers/pending` | Admin | List providers awaiting review |
| PATCH | `/api/v1/providers/:id/verify` | Admin | Set `status` to `verified` or `rejected`; rejection requires `reason` |
| POST/GET | `/api/v1/bookings` | Customer / Customer, Provider, Admin | Create a booking / list owned bookings |
| GET | `/api/v1/bookings/:id` | Booking owner/Admin | View booking and immutable status history |
| GET | `/api/v1/bookings/:id/messages` | Booking customer/provider/Admin | Read paginated message history; messages are returned oldest first within each page |
| POST | `/api/v1/bookings/:id/messages` | Booking customer/provider | Send a 1–500 character text message while status is `confirmed`, `on_the_way`, or `in_progress`; limited to 20 requests per minute per user |
| PATCH | `/api/v1/bookings/:id/messages/read` | Booking customer/provider | Mark the other participant's messages as read |
| GET | `/api/v1/bookings/:id/receipt` | Booking customer, provider, or Admin | View a paid/refunded receipt; returns 404 if not owned and 409 if unpaid |
| PATCH | `/api/v1/bookings/:id/status` | Booking owner/Admin | Apply an allowed status transition; cancellation/rejection needs `reason` |
| GET | `/api/v1/bookings/admin/all` | Admin | Filter and paginate by `status`, `provider`, `category`, `area`, `q`, `from`, and `to` |
| GET | `/api/v1/wallet` | Customer | View wallet balance and latest transactions |
| POST | `/api/v1/bookings/:id/pay` | Customer | Pay a booking from wallet; send unique `Idempotency-Key` header |
| GET/PATCH | `/api/v1/notifications`, `/api/v1/notifications/:id/read` | Signed in | List notifications/unread count and mark one read |
| PATCH | `/api/v1/notifications/read-all` | Signed in | Mark all notifications read |
| GET | `/api/v1/admin/stats` | Admin | Dashboard counts, category/area booking breakdowns, and completed booking-payment revenue by category |
| POST | `/api/v1/admin/wallets/credit` | Admin | Credit a customer wallet (`userId`, `amount`, unique `Idempotency-Key`) |
| GET | `/api/health` | Public | Health check |

Booking IDs use the `SH-YYYY-####` sequence. The booking lifecycle is Requested (`pending`) → Accepted (`confirmed`) → On the way (`on_the_way`) → In Progress (`in_progress`) → Completed (`completed`); providers may decline a request, customers may cancel pending or accepted bookings, and admins may cancel pending, accepted, on-the-way, or in-progress bookings. Status changes are role- and ownership-checked. Mongoose hooks initialize status history and append each transition; direct status or history edits are rejected. Booking chat is participant-only, admin-readable, text-only, and read-only after completion, cancellation, or rejection. Wallet payment and payment-record creation run in a MongoDB transaction, so the MongoDB deployment must support transactions (for example, a replica set or Atlas). Authenticated Socket.IO clients use `auth: { token: "<JWT>" }`; `booking:new` is sent to the provider when a booking is created, `booking:status` to both booking participants when its status changes, `chat:message` to the other booking participant, and `notification:new` to the notification recipient. Notifications are also persisted. Provider document uploads require `IMAGEKIT_PRIVATE_KEY`.
