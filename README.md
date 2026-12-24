# zenread

A small RSS reader built with Next.js and Supabase. Sign in with an emailed code, subscribe to feeds, and read them in three columns.

## Setup

1. Install Node 22 or newer.
2. `npm install`
3. Copy `.env.example` to `.env.local` and fill in your Supabase project URL and anon key.
4. `npm run dev`, then open http://localhost:3000/login

The Supabase project needs a `channels` table (see `database.types.ts`) with Row Level Security limiting rows to their owner, and email OTP sign-in enabled.

See [AGENTS.md](AGENTS.md) for architecture, commands and known problems.
