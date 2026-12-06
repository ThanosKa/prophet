# Billing is the seam between the production and dev Turn, not the database

Date: 2026-12-06

## Decision

`POST /api/agent/chat` and `POST /api/agent/chat/dev` run the same Turn module, `runTurn` in `apps/marketing/lib/agent/turn.ts`. The only thing that differs is a billing adapter passed in: `holdBilling` takes and settles a Hold, `freeBilling` writes the same Run record and charges nothing. Both live in `lib/turn-billing.ts` and talk to the database directly, as ADR-0003 says. There is no database port, and tests stay on PGlite.

## Why

The dev route had its own copy of the Turn and drifted: a random `runId`, no Superseded Run check, and a Run record holding only the last Turn's text. A developer testing on it saw a Turn a user never sees. Billing is the only thing the dev route is meant to change, so billing is where the two must differ. With one Turn module, a fix to the Turn reaches both routes.

## Cost

The adapter's `close(outcome)` takes the Hold's outcome type, so the free adapter answers outcomes it treats as "write the Run record". Each adapter writes the Run record in its own transaction, so two small paths call `writeRunRecord`.

## Rejected alternative

A database port, with the dev route passing a database that drops billing writes. It is the port ADR-0003 rejects, and it puts the line in the wrong place: the dev route must still write the Run record, so the port would have to know which writes are billing.
