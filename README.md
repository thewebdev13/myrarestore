# My Rare Store

Custom eCommerce storefront for **My Rare Store** — *Ordinary ends here.*

Built with a **React + Vite** frontend and a **Node.js + Express + PostgreSQL** API.

## Project structure

```text
myrarestore/
├── frontend/     React storefront (Vite + TypeScript )
│   ├── src/
│   │   ├── pages/        Home + product detail pages
│   │   ├── components/   Header, footer, product card
│   │   ├── data/         Starter catalog used to initialize PostgreSQL
│   │   └── styles/
│   └── public/images/    Product & category images
└── backend/      Node.js Express API
    └── src/index.js
```

## Requirements

- Node.js **20.19+** or **22.12+**
- npm
- PostgreSQL **14+**

## Setup

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Opens at [http://localhost:5173](http://localhost:5173)

### PostgreSQL and API

Create a local database named `myrarestore` (or choose another name), then copy the API
environment template and set your local connection string:

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` and set `DATABASE_URL` to your PostgreSQL username, password, host, port, and
database. Generate two different secrets with `openssl rand -hex 32` and set them as
`JWT_SECRET` and `ADMIN_SETUP_KEY`. Keep this file local; it is ignored by git. Never share these
secrets or database passwords.

On startup, the API creates the `users` and `products` tables if needed. Start the API:

```bash
cd backend
npm install
npm run dev
```

The API runs at [http://localhost:4000](http://localhost:4000). Open `/admin` in the Vite app and
use `ADMIN_SETUP_KEY` to register the first admin. Registration is disabled after the first admin
is created. Admin passwords are hashed, and JWTs are stored in HttpOnly cookies; sessions expire
after one hour. The dashboard seeds the existing starter catalog into a new empty database after
the admin signs in.

The admin dashboard includes a homepage editor for the hero banner, welcome message,
promotion banners, mystery-box call-to-action, and story section. Homepage content is saved
in PostgreSQL and is available on the storefront immediately after publishing.

In development, Vite proxies `/api` requests to the Node server.

### Production deployment

Build and host the frontend separately from the API, or configure a reverse proxy so `/api`
requests on the frontend origin reach the Node server. If they are on different origins, set
`frontend/.env.production`:

```dotenv
VITE_API_URL=https://api.example.com/api
```

Then set the API environment to the frontend's public origin (comma-separate multiple origins):

```dotenv
CLIENT_ORIGIN=https://example.com
COOKIE_SAME_SITE=strict
COOKIE_SECURE=true
```

If the frontend and API are on different sites, use `COOKIE_SAME_SITE=none` and
`COOKIE_SECURE=true`; both origins must use HTTPS. Rebuild the frontend after changing
`VITE_API_URL`.

### Razorpay checkout

Create a Razorpay account and add the API credentials to `backend/.env`:

```dotenv
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_key_secret
```

Use test credentials while testing. Replace them with live credentials only after your store
is ready for real payments, then restart the API. The checkout uses Razorpay-hosted payment UI,
and the backend verifies the payment signature before confirming an order. Never expose
`RAZORPAY_KEY_SECRET` in frontend files or commit it to git.

### Customer accounts

Customers can register and sign in from the storefront, then manage their profile and view
their order history at `/account`. Customer sessions are separate from administrator sessions.
Guest checkout remains available.

### Users and roles

Administrators can manage users from **Users** in the admin dashboard:

- **Administrator** — full access, including users, payment settings, products, content,
  coupons, and orders.
- **Manager** — manages homepage content, products, coupons, and orders; cannot manage users
  or payment credentials.
- **Customer** — can only access their own account profile and order history.

Role permissions are enforced by the API. Assign roles from the Users screen, and use the
permission guide shown there to review each role before changing access.

### Store settings and marketing

Administrators can enable or disable Razorpay and cash on delivery from **Settings** in the
dashboard. Razorpay remains unavailable until both credentials are configured.

The **Orders & Marketing** dashboard page lists recent orders, allows status updates, and
creates percentage or fixed-value coupons. Coupon eligibility, expiration, usage limits,
minimum order totals, and discounts are validated by the API during checkout.

### Shipping and fulfillment

Administrators can configure shipping from **Settings**:

- Enable or disable delivery
- Set flat shipping fees and free-shipping thresholds
- Restrict delivery to selected six-digit PIN codes
- Configure package weight and dimensions
- Use manual tracking or Shiprocket shipment creation
- Store encrypted Shiprocket credentials without editing `.env`
- Automatically create Shiprocket shipments after payment or COD confirmation

Product editing also includes package weight and dimensions. Checkout validates the delivery PIN
and receives the shipping fee from the server. Orders can be marked processing, shipped,
delivered, or cancelled and can store a tracking/AWB number.

### Media library

Products and the homepage hero can select images from the admin media library. Uploads are
optimized to WebP, stored in `backend/uploads`, and recorded in PostgreSQL. The API serves them
from `/api/media/...`.

To migrate existing frontend static images into the database-backed media library:

```bash
cd backend
npm run migrate:media
```

For production, mount `backend/uploads` on persistent storage so uploaded files survive deploys.

## Current features

- Homepage matching the client design
- Product detail pages (`/product/:slug`)
- Cart count, wishlist toggles, and toast messages (UI only)
- Shared header / footer navigation
- PostgreSQL-backed products and one-time initial admin registration with authenticated product
  create/update/delete at `/admin`
- Web/API lint scripts and API product-validation tests

## Important

Protect `backend/.env` and use HTTPS in production. Rotating `JWT_SECRET` invalidates existing admin
sessions. Only the first admin can be registered using the setup key; there is no public account
registration endpoint.

## Scripts

| Location | Command | Description |
|---|---|---|
| `frontend/` | `npm run dev` | Start React dev server |
| `frontend/` | `npm run build` | Production build |
| `frontend/` | `npm run lint` | Lint the frontend |
| `backend/` | `npm start` | Start API |
| `backend/` | `npm run dev` | Start API with nodemon and development admin routes |
| `backend/` | `npm run lint` | Lint the API |
| `backend/` | `npm test` | Run API validation tests |

## License

Private project — all rights reserved.
