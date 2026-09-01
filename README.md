# Drivly — Backend API

The backend service for **Drivly**, a premium car rental and vehicle marketplace platform. It exposes a REST API for browsing vehicles, managing listings, and handling bookings, backed by MongoDB and secured with JWT authentication verified against a [Better Auth](https://www.better-auth.com/) JWKS endpoint.

[![Live](https://img.shields.io/badge/live-drivly--backend.vercel.app-C7A76C?style=flat-square)](https://drivly-backend.vercel.app/)
[![Node.js](https://img.shields.io/badge/node-18%2B-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/express-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/mongodb-47A248?style=flat-square&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Deployed on Vercel](https://img.shields.io/badge/deployed%20on-vercel-black?style=flat-square&logo=vercel&logoColor=white)](https://vercel.com/)

**Live API:** [drivly-backend.vercel.app](https://drivly-backend.vercel.app/)

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Collections](#database-collections)
- [API Reference](#api-reference)
  - [Health Check](#health-check)
  - [Cars](#cars)
  - [Bookings](#bookings)
  - [Listings (Add Car)](#listings-add-car)
  - [Featured](#featured)
- [Authentication](#authentication)
- [Error Handling Notes](#error-handling-notes)
- [Project Structure](#project-structure)
- [Roadmap Ideas](#roadmap-ideas)

---

## Tech Stack

| Layer          | Technology                                  |
| -------------- | -------------------------------------------- |
| Runtime        | Node.js                                      |
| Web framework  | [Express](https://expressjs.com/)            |
| Database       | [MongoDB](https://www.mongodb.com/) (native driver) |
| Authentication | JWT verification via [`jose-cjs`](https://www.npmjs.com/package/jose-cjs) against a Better Auth JWKS endpoint |
| Config         | [`dotenv`](https://www.npmjs.com/package/dotenv) |
| Cross-origin   | [`cors`](https://www.npmjs.com/package/cors) |
| Hosting        | [Vercel](https://vercel.com/)                |

## Architecture

This service does not issue or manage user sessions itself. Authentication is delegated to a separate Better Auth instance (the Drivly frontend/auth service). This API only **verifies** incoming JSON Web Tokens:

1. The client obtains a JWT from the Better Auth service.
2. The client sends the JWT as a `Bearer` token on protected routes.
3. This API fetches the auth service's public signing keys from `{BASE_URL}/api/auth/jwks` (cached and auto-refreshed by `jose`'s remote JWK set) and verifies the token's signature.
4. Requests with a missing, malformed, or invalid token are rejected before reaching the route handler.

The API also proactively pins DNS resolution to Google's public resolvers (`8.8.8.8`, `8.8.4.4`) at startup to avoid intermittent DNS resolution issues when connecting to MongoDB Atlas SRV records in some hosting environments.

## Prerequisites

- Node.js 18+
- A MongoDB connection string (Atlas or self-hosted)
- A running Better Auth instance that exposes a JWKS endpoint at `/api/auth/jwks`

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env   # then fill in the values

# 3. Start the server
node index.js
```

> The exact entry filename and any `npm start` / `npm run dev` scripts depend on how `package.json` is configured in this repo — adjust the command above if yours differs.

On a successful boot, you should see:

```
Pinged your deployment. You successfully connected to MongoDB!
Server is running on port 5000
```

## Environment Variables

Create a `.env` file in the project root with the following keys:

| Variable       | Required | Description                                                                 |
| -------------- | :------: | ----------------------------------------------------------------------------- |
| `MONGODB_URI`  | Yes      | MongoDB connection string. Database used: `drivly`.                          |
| `PORT`         | No       | Port the Express server listens on. Defaults to `5000`.                      |
| `BASE_URL`     | Yes      | Base URL of the Better Auth service, used to resolve `{BASE_URL}/api/auth/jwks` for JWT verification. |

> **Never commit your `.env` file.** Rotate `MONGODB_URI` immediately if it is ever exposed publicly.

## Database Collections

All collections live in the `drivly` database.

| Collection   | Purpose                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------- |
| `cars`       | The canonical set of vehicles available on the platform, including `booking_count`.               |
| `bookings`   | Rental bookings, each referencing a `car_id` and `user_id`.                                        |
| `AddCar`     | A mirror of vehicles as added/managed by their owning users (kept in sync with `cars` on create, update, delete, and booking-count changes). |

## API Reference

Base URL: `https://drivly-backend.vercel.app` (production) or `http://localhost:{PORT}` (local).

Protected routes require an `Authorization: Bearer <token>` header containing a valid JWT issued by the Better Auth service. Unauthenticated or invalid requests receive `401 Unauthorized` or `403 Forbidden` respectively.

### Health Check

| Method | Route | Auth | Description                     |
| ------ | ----- | :--: | -------------------------------- |
| GET    | `/`   | No   | Returns a plain welcome message. |

### Cars

| Method | Route        | Auth | Description                                                                 |
| ------ | ------------ | :--: | ----------------------------------------------------------------------------- |
| GET    | `/cars`      | No   | Returns all cars.                                                            |
| GET    | `/cars/:id`  | No   | Returns a single car by its MongoDB `_id`.                                   |
| POST   | `/car`       | Yes  | Creates a new car. Server generates the `_id` and initializes `booking_count` to `0`. Also mirrored into `AddCar`. |
| PATCH  | `/cars/:id`  | Yes  | Updates a car by `_id`. `booking_count` is stripped from the payload and cannot be modified this way. Mirrored into `AddCar`. |
| DELETE | `/cars/:id`  | Yes  | Deletes a car by `_id` from both `cars` and `AddCar`.                        |

**Create car — example request body**

```json
{
  "name": "BMW M4 Competition",
  "brand": "BMW",
  "model": "M4 Competition",
  "image": ["https://example.com/bmw-m4.jpg"],
  "year": 2025,
  "type": "Sports Coupe",
  "daily_rent_price": 220,
  "seat_capacity": 4,
  "transmission": "Automatic",
  "fuel_type": "Petrol",
  "pickup_location": "Gulshan, Dhaka",
  "availability": true
}
```

### Bookings

| Method | Route              | Auth | Description                                                                 |
| ------ | ------------------- | :--: | ----------------------------------------------------------------------------- |
| POST   | `/booking`          | Yes  | Creates a booking and increments the referenced car's `booking_count` by 1.  |
| GET    | `/booking/:userID`  | Yes  | Returns all bookings placed by a given `user_id`.                            |
| DELETE | `/booking/:id`      | Yes  | Cancels a booking by `_id` and decrements the referenced car's `booking_count` by 1. |

**Create booking — example request body**

```json
{
  "car_id": "6a8f44476c5866377f97e08b",
  "user_id": "user_12345",
  "start_date": "2026-09-10",
  "end_date": "2026-09-14",
  "pickup_location": "Gulshan, Dhaka",
  "driver_needed": false,
  "note": "Please have the car ready by 9am.",
  "total_price": 880
}
```

### Listings (Add Car)

| Method | Route               | Auth | Description                                                       |
| ------ | -------------------- | :--: | -------------------------------------------------------------------- |
| GET    | `/add-car/:userID`  | Yes  | Returns all vehicles a given user has personally listed on Drivly.  |

### Featured

| Method | Route       | Auth | Description                                   |
| ------ | ----------- | :--: | ----------------------------------------------- |
| GET    | `/featured` | No   | Returns up to 6 cars for homepage/featured use. |

## Authentication

- Tokens are verified, not issued, by this service.
- Verification uses a remote JWK set (`createRemoteJWKSet`) pointed at `{BASE_URL}/api/auth/jwks`, so key rotation on the auth side is picked up automatically without redeploying this API.
- A request is rejected with:
  - `401 Unauthorized` if the `Authorization` header or bearer token is missing.
  - `403 Forbidden` if the token is present but fails signature or claim verification.

## Error Handling Notes

This is a lean, functional backend. A few things worth knowing if you extend it:

- Most route handlers assume well-formed input (e.g. a valid `ObjectId` string) and do not currently wrap MongoDB calls in `try/catch`. Malformed IDs or unexpected payloads may surface as unhandled errors rather than clean `4xx` responses.
- `client.close()` is intentionally never called, since the MongoClient is meant to stay connected for the lifetime of the long-running server process.
- The `/booking/:id` delete route looks the booking up before deleting it (to know which car's `booking_count` to decrement); if the booking does not exist, this will need a not-found guard.

## Project Structure

```
.
├── index.js        # Express app, MongoDB connection, JWT verification, and all routes
├── .env             # Environment variables (not committed)
└── package.json
```

## Roadmap Ideas

- Centralized error-handling middleware and consistent JSON error shapes.
- Input validation (e.g. via `zod` or `joi`) on car and booking payloads.
- Pagination and filtering on `GET /cars`.
- Rate limiting on public routes.
- Automated tests around the auth middleware and booking-count invariants.

---

Built for **Drivly** — a car rental experience designed to feel premium from the API up.