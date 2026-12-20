# Google News P0 — handoff for Sabu

## Search Console and Publisher Center

1. Verify `thebharathnews.com` in [Google Search Console](https://search.google.com/search-console) with a DNS TXT record at the domain host.
2. Submit sitemaps:
   - `https://www.thebharathnews.com/sitemap.xml`
   - `https://www.thebharathnews.com/sitemap-news-en.xml`
   - `https://www.thebharathnews.com/sitemap-news-ml.xml`
3. Open [Publisher Center](https://publishercenter.google.com/) for branding. It does not control News inclusion (automatic since 2025), but it helps identity.

## Environment

- Set `AGGREGATOR_INDEXABLE=false` on Railway (default behaviour). Aggregated RSS stories are `noindex,follow` and excluded from sitemaps.
- Run new Supabase migrations in `supabase/migrations/2026122010_source_type.sql`, `2026122020_article_image_meta.sql`, and `2026122030_featured.sql` in the SQL editor if they are not applied by CI.

## Validation checklist (production)

None of these have been run yet. They need the code deployed and the migrations applied first.

1. `curl -s https://www.thebharathnews.com/ | grep -c '<h3'` → expect real headlines in the raw HTML, and no "Loading..." text.
2. `curl -s` on an original article → headline in HTML, `application/ld+json` present, visible `Published … GST` time.
3. Aggregated article → `noindex` in metadata; absent from both news sitemaps.
4. Original published in last 48h → appears in `sitemap-news-en.xml` within five minutes of publish.
5. Facebook Sharing Debugger on a fresh original URL → title, description and image (image size depends on the source photo; it is not cropped to 1200×630).
6. Desk → bulk reject/restore/assign with a shared note and audit batch ID. Bulk publish exists in the API only; there is no desk button yet.
7. Schedule a staging story for ten minutes ahead (Asia/Dubai) → publishes within five minutes of the time, appears in the news sitemap, home refreshes.

## Per-section status (engineering)

| § | Status | Notes |
|---|--------|--------|
| 1 Rendering | Done differently | Home and section first pages server-seeded; personalised rails still client-side. |
| 2 Originals vs aggregator | Partly done | `source_type`, `AGGREGATOR_INDEXABLE`, noindex + sitemap filter. No desk field or validation for `licensed` + licence reference yet. |
| 3 NewsArticle JSON-LD | Done | Person author when the byline has a profile, capped headline, image credit, Dubai dates. |
| 4 Dates | Done | Visible `<time>` + shared ISO across schema and sitemap. |
| 5 News sitemaps | Done | `sitemap-news-en.xml` / `sitemap-news-ml.xml`, 48h, originals only. |
| 6 robots / canonical | Done | Three sitemaps listed; UTM/fbclid stripped via middleware. |
| 7 Trust / authors | Partly done | `/editorial-policy`, `/corrections`, author `ProfilePage` schema. About page copy not rewritten; author social links have a column but no editing UI. |
| 8 hreflang | Done | `?lang=ml`, `html lang`, reciprocal alternates when translation exists. |
| 9 Social / favicon | Done differently | OG tags use the story photo as-is; no 1200×630 crop. Existing icon set. |
| 10 Images | Done | Desk requires credit + alt text (8+ characters, not the headline) on publish; Commons/Openverse fill source URL and licence. |
| 11 Workflow | Partly done | Bulk assign in the desk; bulk publish in the API only; `held_sensitive` + admin release; featured flag. Cron is still every five minutes, not every minute. |
| 12 Corrections | Done | "Corrected {date} GST" note at the foot of the story, `/corrections` log, unpublish explanation page with noindex. |
| 13 Search Console | Blocked on Sabu | DNS verification and sitemap submit only Sabu can complete. |

## Worker note

Scheduled publish is triggered every **five minutes** from the Cloudflare worker (`*/5` cron). For sub-minute scheduling, upgrade cron or call `POST /api/cron/publish-scheduled` more often after a worker deploy.