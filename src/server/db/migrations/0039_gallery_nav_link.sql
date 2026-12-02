-- A navigation saved from Settings overrides the default links, so add Gallery to it: after
-- Our Work (else at the end), unless it is already listed or all eight places are taken.
UPDATE "settings"
SET "value" = jsonb_set(
  "value",
  '{links}',
  (
    SELECT jsonb_agg(link ORDER BY position)
    FROM (
      SELECT link, position::numeric AS position
      FROM jsonb_array_elements("value" -> 'links') WITH ORDINALITY AS t(link, position)
      UNION ALL
      SELECT
        '{"label": "Gallery", "href": "/gallery", "mobileOnly": false}'::jsonb,
        coalesce(
          (SELECT position + 0.5 FROM jsonb_array_elements("value" -> 'links') WITH ORDINALITY AS w(link, position)
            WHERE link ->> 'href' = '/our-work' LIMIT 1),
          1000
        )
    ) AS merged
  )
)
WHERE "key" = 'navigation'
  AND CASE WHEN jsonb_typeof("value" -> 'links') = 'array' THEN
    jsonb_array_length("value" -> 'links') < 8
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements("value" -> 'links') AS e(link) WHERE link ->> 'href' = '/gallery')
  ELSE false END;
--> statement-breakpoint
UPDATE "settings"
SET "draft" = jsonb_set(
  "draft",
  '{links}',
  (
    SELECT jsonb_agg(link ORDER BY position)
    FROM (
      SELECT link, position::numeric AS position
      FROM jsonb_array_elements("draft" -> 'links') WITH ORDINALITY AS t(link, position)
      UNION ALL
      SELECT
        '{"label": "Gallery", "href": "/gallery", "mobileOnly": false}'::jsonb,
        coalesce(
          (SELECT position + 0.5 FROM jsonb_array_elements("draft" -> 'links') WITH ORDINALITY AS w(link, position)
            WHERE link ->> 'href' = '/our-work' LIMIT 1),
          1000
        )
    ) AS merged
  )
)
WHERE "key" = 'navigation'
  AND CASE WHEN jsonb_typeof("draft" -> 'links') = 'array' THEN
    jsonb_array_length("draft" -> 'links') < 8
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements("draft" -> 'links') AS e(link) WHERE link ->> 'href' = '/gallery')
  ELSE false END;
