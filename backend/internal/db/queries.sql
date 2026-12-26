-- name: ListCategories :many
SELECT id, slug, name
FROM categories
ORDER BY id ASC;

-- name: ListWords :many
SELECT
    w.id,
    w.category_id,
    c.slug AS category_slug,
    c.name AS category_name,
    w.position,
    w.english,
    w.tamil,
    w.romanized,
    w.pronunciation,
    w.example_tamil,
    w.example_romanized,
    w.example_english,
    w.word_audio_url,
    w.example_audio_url,
    w.verified
FROM words w
JOIN categories c ON c.id = w.category_id
WHERE (@category::text = '' OR c.slug = @category)
  AND (
      @q::text = ''
      OR w.english ILIKE '%' || @q || '%'
      OR w.romanized ILIKE '%' || @q || '%'
      OR w.pronunciation ILIKE '%' || @q || '%'
      OR w.tamil ILIKE '%' || @q || '%'
  )
ORDER BY w.position ASC;

-- name: ListPhrases :many
SELECT
    p.id,
    p.category_id,
    c.slug AS category_slug,
    c.name AS category_name,
    p.position,
    p.english,
    p.tamil,
    p.pronunciation,
    p.audio_url,
    p.verified
FROM phrases p
JOIN categories c ON c.id = p.category_id
WHERE (@category::text = '' OR c.slug = @category)
  AND (
      @q::text = ''
      OR p.english ILIKE '%' || @q || '%'
      OR p.pronunciation ILIKE '%' || @q || '%'
      OR p.tamil ILIKE '%' || @q || '%'
  )
ORDER BY p.position ASC;

-- name: UpsertCategory :one
INSERT INTO categories (slug, name)
VALUES ($1, $2)
ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
RETURNING id, slug, name;

-- name: UpsertWord :one
INSERT INTO words (
    category_id,
    position,
    english,
    tamil,
    romanized,
    pronunciation,
    example_tamil,
    example_romanized,
    example_english,
    word_audio_url,
    example_audio_url,
    verified
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
ON CONFLICT (position) DO UPDATE SET
    category_id = EXCLUDED.category_id,
    english = EXCLUDED.english,
    tamil = EXCLUDED.tamil,
    romanized = EXCLUDED.romanized,
    pronunciation = EXCLUDED.pronunciation,
    example_tamil = EXCLUDED.example_tamil,
    example_romanized = EXCLUDED.example_romanized,
    example_english = EXCLUDED.example_english,
    word_audio_url = EXCLUDED.word_audio_url,
    example_audio_url = EXCLUDED.example_audio_url,
    verified = EXCLUDED.verified
RETURNING id;

-- name: UpsertPhrase :one
INSERT INTO phrases (
    category_id,
    position,
    english,
    tamil,
    pronunciation,
    audio_url,
    verified
) VALUES ($1, $2, $3, $4, $5, $6, $7)
ON CONFLICT (position) DO UPDATE SET
    category_id = EXCLUDED.category_id,
    english = EXCLUDED.english,
    tamil = EXCLUDED.tamil,
    pronunciation = EXCLUDED.pronunciation,
    audio_url = EXCLUDED.audio_url,
    verified = EXCLUDED.verified
RETURNING id;

-- name: CreateSuggestion :one
INSERT INTO suggestions (kind, english, tamil, note)
VALUES ($1, $2, $3, $4)
RETURNING id, kind, english, tamil, note, created_at;
