# Sahulat architecture

```mermaid
flowchart LR
    Browser["React client<br/>React · Tailwind · Axios · Context"]
    API["Express API<br/>REST · JWT · role/ownership guards"]
    Socket["Socket.IO<br/>authenticated user rooms"]
    DB[("MongoDB<br/>Mongoose models")]
    ImageKit["ImageKit storage<br/>provider verification documents"]

    Browser -->|"HTTPS /api/v1"| API
    Browser <-->|"Socket.IO · auth token/cookie"| Socket
    API <-->|"models, aggregations, transactions"| DB
    API -->|"validated document uploads"| ImageKit
    API -->|"booking:new · booking:status · notification:new<br/>emit to user:<id>"| Socket

    subgraph Lifecycle["Booking status lifecycle"]
        Pending["pending"]
        Confirmed["confirmed"]
        OnTheWay["on_the_way"]
        InProgress["in_progress"]
        Completed["completed"]
        Cancelled["cancelled"]
        Rejected["rejected"]
        Pending --> Confirmed --> OnTheWay --> InProgress --> Completed
        Pending -. "customer/admin cancellation" .-> Cancelled
        Confirmed -. "customer/admin cancellation" .-> Cancelled
        OnTheWay -. "admin cancellation" .-> Cancelled
        InProgress -. "admin cancellation" .-> Cancelled
        Pending -. "provider decline" .-> Rejected
    end

    API -->|"validated transitions"| Lifecycle
```

## Request flow

The React client sends JSON requests to the Express API under `/api/v1`. The API authenticates a JWT from the bearer header or HTTP-only session cookie, checks the user's role and (for bookings) ownership, then reads or updates MongoDB through Mongoose. Wallet payment and refund changes use MongoDB transactions so a wallet adjustment, payment record, and booking payment state commit together. Provider verification files are checked by type and size before being uploaded to ImageKit.

After a booking is created or its status changes, the API emits a small event through Socket.IO. The Socket.IO handshake authenticates the same user identity and joins `user:<userId>`. Booking status changes are sent to both the customer and provider rooms; new bookings go to the provider room; stored notifications are sent to the recipient room. The frontend shares one socket connection per authenticated user and removes component listeners when views unmount.

## Persistence notes

Each booking stores a category slug/name and service-area snapshot so admin breakdowns and filters remain tied to the booking rather than future service edits. Existing bookings can be populated from their linked service with `npm run backfill:booking-fields`. Booking status history is append-only through model transition hooks.
