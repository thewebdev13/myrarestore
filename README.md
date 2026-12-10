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

In development, Vite proxies `/api` requests to the Node server.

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
