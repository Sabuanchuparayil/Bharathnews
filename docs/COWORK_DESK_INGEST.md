# Claude Cowork → Editorial desk drafts

Cowork can push unpublished bilingual drafts into the review queue.

## Endpoint

`POST https://www.thebharathnews.com/api/desk/ingest`

Headers:

```http
Authorization: Bearer <DESK_INGEST_SECRET>
Content-Type: application/json
```

Or `X-API-Key: <DESK_INGEST_SECRET>`.

Body: one article object, a JSON array, or `{ "articles": [ ... ] }` (max 10).

Drafts are always saved as `editorial_status: draft`. They never auto-publish. Send the `translation` block too: a story cannot be published until it has both an English and a Malayalam version.

## Example

```bash
curl -X POST https://www.thebharathnews.com/api/desk/ingest \
  -H "Authorization: Bearer $DESK_INGEST_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "UAE updates golden visa rules for skilled workers",
    "summary": "What Indian professionals in the Gulf need to know.",
    "fullContent": "Full English article body here...",
    "category": "gcc",
    "language": "en",
    "author": "Bharath News Desk",
    "authorSlug": "bharath-news-desk",
    "tags": ["uae", "visa", "nri"],
    "imageUrl": "https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=800&h=450&fit=crop&crop=center&editorial=1",
    "imageCredit": "Photo: Unsplash",
    "translation": {
      "lang": "ml",
      "title": "Malayalam title",
      "summary": "Malayalam summary",
      "fullContent": "Malayalam full article..."
    }
  }'
```

## Editor flow

1. Cowork posts drafts here every 2 hours
2. Open https://www.thebharathnews.com/desk/review
3. Edit, request changes, or approve and publish. Publishing asks for the editorial board member who signs it off (they become the byline) and a confirmed category.

A matching title and language created in the last seven days is returned as a duplicate when that story is still a draft, scheduled, held, needs revision, or published. A rejected or unpublished story does not block a new draft.

## Actions on an existing story

API keys create drafts only. `POST /api/desk/ingest/story` returns 403 for every key.

A signed-in editor schedules, publishes, corrects, and unpublishes from the newsroom desk:

`POST https://www.thebharathnews.com/api/desk/articles/<id>`

```json
{ "action": "publish", "publisherSlug": "satheesh-vellayambalam", "category": "gcc" }
```

- `{ "action": "correct", "correctionNote": "Updated the deadline time.", "title": "...", "fullContent": "..." }`
- `{ "action": "unpublish", "notes": "Taken down for a factual correction." }`

## Keys

Newsroom staff can open `/desk/api` from the desk or from Settings. Editors and admins create and revoke keys there. The environment secret still works.

## Env

Set `DESK_INGEST_SECRET` in Railway and local `.env.local`, or create a revocable key in the desk.
