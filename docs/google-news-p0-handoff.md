# Google News P0 — handoff for Sabu

## Search Console and Publisher Center

Search Console property `https://www.thebharathnews.com/` is verified. Sitemaps submitted:

- `sitemap.xml` — Success
- `sitemap-news-en.xml` — Success
- `sitemap-news-ml.xml` — 1 error, Missing XML tag, because the Malayalam feed is empty until a Malayalam original is published

Publisher Center branding is still optional. It does not control News inclusion (automatic since 2025).

## Environment

- `AGGREGATOR_INDEXABLE=false` is set on Railway. Aggregated RSS stories are `noindex,follow` and excluded from sitemaps.
- Migrations `2026122010`, `2026122020`, and `2026122030` are applied on the production database.

## Validation checklist (production)

Run on production after this deploy:

1. `curl -s https://www.thebharathnews.com/ | grep -c '<h3'` → expect real headlines in the raw HTML, and no "Loading..." text.
2. `curl -s` on an original article → headline in HTML, `application/ld+json` present, visible `Published … GST` time.
3. Aggregated article → `noindex` in metadata; absent from both news sitemaps.
4. Original published in last 48h → appears in `sitemap-news-en.xml` within five minutes of publish.
5. Facebook Sharing Debugger on a fresh original URL → title, description and a 1200×630 share image.
6. Desk → bulk reject/restore/assign/publish with a shared note and audit batch ID.
7. Schedule a staging story for ten minutes ahead (Asia/Dubai) → publishes within about a minute of the time, appears in the news sitemap, home refreshes.
8. A made-up article URL returns HTTP 404.

## Per-section status (engineering)

| § | Status | Notes |
|---|--------|--------|
| 1 Rendering | Done differently | Home and section first pages server-seeded; personalised rails still client-side. |
| 2 Originals vs aggregator | Done | `source_type`, `AGGREGATOR_INDEXABLE`, noindex + sitemap filter. Desk can mark a story licensed and requires a licence reference. |
| 3 NewsArticle JSON-LD | Done | Person author when the byline has a profile, capped headline, image credit, Dubai dates. |
| 4 Dates | Done | Visible `<time>` + shared ISO across schema and sitemap. |
| 5 News sitemaps | Done | `sitemap-news-en.xml` / `sitemap-news-ml.xml`, 48h, originals only. |
| 6 robots / canonical | Done | Three sitemaps listed; UTM/fbclid stripped via middleware. |
| 7 Trust / authors | Done | `/editorial-policy`, `/corrections`, author `ProfilePage` schema, author social links. About page names Seeglob Services LLP, the editor-in-chief, and English and Malayalam coverage. |
| 8 hreflang | Done | `?lang=ml`, `html lang`, reciprocal alternates when translation exists. |
| 9 Social / favicon | Done | Article share images are generated at 1200×630 from the cover photo and headline. |
| 10 Images | Done | Desk requires credit + alt text (8+ characters, not the headline) on publish; Commons/Openverse fill source URL and licence. |
| 11 Workflow | Done | Bulk assign and bulk publish in the desk; `held_sensitive` + admin release; featured flag. The worker's every-minute cron publishes due desk stories. |
| 12 Corrections | Done | "Corrected {date} GST" note at the foot of the story, `/corrections` log, unpublish explanation page with noindex. |
| 13 Search Console | Done | Property verified. English news sitemap and main sitemap submitted. Malayalam news sitemap waits on the first Malayalam original. |

## Worker note

The worker is deployed with five crons. `* * * * *` only publishes due desk stories. `*/5` still runs the regular publish and distribution tick. Scheduled-publish timing still needs a live test.