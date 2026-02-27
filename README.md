# Bitespeed Identity Reconciliation Service

This repository contains a Node.js/TypeScript Express backend that implements the `/identify` endpoint described in the task. It uses Prisma with a SQLite database for simplicity.

## Getting Started

> **Note:** the current environment used for development may not have enough disk space to install dependencies. If you run into `ENOSPC`, try on a local machine or cloud environment with sufficient storage.

1. **Install dependencies**
   ```sh
   npm install
   ```
2. **Run database migrations**
   ```sh
   npx prisma migrate dev --name init
   ```
3. **Start the server in development**
   ```sh
   npm run dev
   ```

The server listens on port `3000` by default and exposes the `POST /identify` endpoint.

### Request format

```json
{
  "email": "string?",
  "phoneNumber": "string?"
}
```

Either `email` or `phoneNumber` (or both) must be provided.

### Response format

```json
{
  "contact": {
    "primaryContatctId": number,
    "emails": string[],
    "phoneNumbers": string[],
    "secondaryContactIds": number[]
  }
}
```

### Example

With the database state as described in the task, a request

```json
{ "email": "mcfly@hillvalley.edu", "phoneNumber": "123456" }
```

will yield

```json
{
  "contact": {
    "primaryContatctId": 1,
    "emails": ["lorraine@hillvalley.edu","mcfly@hillvalley.edu"],
    "phoneNumbers": ["123456"],
    "secondaryContactIds": [23]
  }
}
```

### Deployment

You can deploy this app to any Node.js hosting platform (Render, Heroku, etc.). Ensure the `DATABASE_URL` environment variable points to a writable SQLite file or another SQL database. The endpoint URL should be added to this README once hosted.

## Database schema

See `prisma/schema.prisma` for the `Contact` model.

## Development notes

- The identify logic is implemented in `src/index.ts`.
- Primary contacts are determined by oldest `createdAt` among linked records.
- Contacts are linked when they share an email or phone number.

---

Please make sure to push commits with descriptive messages as you proceed.
