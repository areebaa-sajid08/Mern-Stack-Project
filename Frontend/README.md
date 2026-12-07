# Sahulat frontend

Responsive React marketplace and role-based workspaces for the Sahulat Services Platform.

## Run locally

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set `VITE_API_URL` to the backend base URL (default: `http://localhost:3000/api/v1`). This local URL is for development only.
3. Start the API and seed its service categories with `npm run seed` from the backend folder.
4. Start the frontend with `npm run dev`.

The app includes public service discovery, sign-up/sign-in, customer bookings and wallet, provider document verification and service management, admin review/reporting, booking-based customer/provider chat, and persisted/realtime notifications. Chat is text-only, available during confirmed/in-progress bookings, and read-only for completed or cancelled bookings. Frontend API requests include credentials and use the backend's versioned routes. Signed-in Socket.IO clients authenticate with the session JWT and consume `booking:new`, `booking:status`, `chat:message`, and `notification:new` events.

Run `npm run build` and `npm run lint` before deploying. The production web server should route SPA paths such as `/bookings`, `/provider`, and `/admin` back to `index.html`.

For Vercel, set `VITE_API_URL` to the deployed backend's public HTTPS URL ending in `/api/v1`; do not use `localhost`. Deploy the backend first and allow `https://mern-stack-project-jjbf.vercel.app` in its CORS configuration.
