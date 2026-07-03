# Cargo Insurance Backend (NestJS)

NestJS backend for cargo insurance workflows with JWT authentication, role-based access, MongoDB, AI risk integration, premium calculation, and admin analytics.

## Features

- JWT authentication with client/admin roles
- Insurance request lifecycle management
- External AI risk prediction and forecast integration
- Premium calculation and storage
- Admin validation, analytics, and forecasting endpoints
- Swagger documentation

## Setup

1. Install dependencies:

   npm install

2. Create environment file:

   Copy `.env.example` to `.env` and update values.

3. Run in development:

   npm run start:dev

4. Swagger docs:

  http://localhost:3000/api

## Environment Variables

- PORT
- MONGODB_URI
- JWT_SECRET
- JWT_EXPIRES_IN
- AI_SERVICE_URL
- CORS_ORIGIN
- DATADOCKED_BASE_URL
- DATADOCKED_API_KEY
- DATADOCKED_TIMEOUT_MS

## Flutter (star_client) Integration

- Backend base URL expected by the app is /api.
- Recommended runtime override for Flutter:
  - Android emulator: flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api
  - iOS simulator: flutter run --dart-define=API_BASE_URL=http://localhost:3000/api
  - Physical device: flutter run --dart-define=API_BASE_URL=http://YOUR_LAN_IP:3000/api

Notes:
- Auth is wired to /auth/register, /auth/login, and /users/profile.
- Insurance flow creates requests with /requests and then reads /risk/:requestId and /premium/:requestId.

## API Summary

- Auth
  - POST /api/auth/register
  - POST /api/auth/login
- Users
  - GET /api/users/profile
  - PATCH /api/users/profile
  - GET /api/users (admin)
  - GET /api/users/:id (admin)
- Insurance Requests
  - POST /api/requests
  - GET /api/requests
  - GET /api/requests/:id
  - PATCH /api/requests/:id
  - DELETE /api/requests/:id
- Risk Assessment
  - POST /api/risk/assess/:requestId (admin)
  - GET /api/risk/:requestId
- Premium
  - POST /api/premium/calculate/:requestId (admin)
  - GET /api/premium/:requestId
- Admin
  - GET /api/admin/pending-requests
  - POST /api/admin/validate/:requestId
  - GET /api/admin/analytics
  - GET /api/admin/forecast
- Claims
  - GET /api/claims
  - GET /api/claims/:id
  - POST /api/claims/:id/verify (admin)
