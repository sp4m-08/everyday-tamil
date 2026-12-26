CREATE TABLE categories (
    id BIGSERIAL PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
);

CREATE TABLE words (
    id BIGSERIAL PRIMARY KEY,
    category_id BIGINT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    position INT NOT NULL UNIQUE,
    english TEXT NOT NULL,
    tamil TEXT NOT NULL,
    romanized TEXT NOT NULL,
    pronunciation TEXT NOT NULL,
    example_tamil TEXT NOT NULL,
    example_romanized TEXT NOT NULL,
    example_english TEXT NOT NULL,
    word_audio_url TEXT NOT NULL DEFAULT '',
    example_audio_url TEXT NOT NULL DEFAULT '',
    verified BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_words_category_id ON words(category_id);

CREATE TABLE phrases (
    id BIGSERIAL PRIMARY KEY,
    category_id BIGINT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    position INT NOT NULL UNIQUE,
    english TEXT NOT NULL,
    tamil TEXT NOT NULL,
    pronunciation TEXT NOT NULL,
    audio_url TEXT NOT NULL DEFAULT '',
    verified BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_phrases_category_id ON phrases(category_id);
