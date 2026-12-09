-- +goose Up
-- +goose StatementBegin
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name          VARCHAR(100) NOT NULL,
    email         VARCHAR(150) NOT NULL UNIQUE,
    phone         VARCHAR(20)  NOT NULL,
    password_hash TEXT         NOT NULL,
    avatar_mood   VARCHAR(24)  NOT NULL DEFAULT 'happy'
                  CHECK (avatar_mood IN ('happy', 'cool', 'detective', 'panicked', 'radar', 'shy', 'thinking', 'sleepy', 'ecstatic')),
    role          VARCHAR(10)  NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE sessions (
    token_hash CHAR(64)    PRIMARY KEY,
    user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_agent TEXT        NOT NULL DEFAULT '',
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sessions_user_id ON sessions(user_id);

CREATE TABLE items (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id        UUID             NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type               VARCHAR(10)      NOT NULL CHECK (type IN ('found', 'lost')),
    title              VARCHAR(120)     NOT NULL,
    description        TEXT             NOT NULL,
    category           VARCHAR(40)      NOT NULL,
    latitude           DOUBLE PRECISION NOT NULL,
    longitude          DOUBLE PRECISION NOT NULL,
    location_label     VARCHAR(160)     NOT NULL,
    event_time         TIMESTAMPTZ      NOT NULL,
    is_blurred         BOOLEAN          NOT NULL DEFAULT FALSE,
    image_private_path TEXT,
    image_public_path  TEXT,
    image_embedding    vector(768),
    text_embedding     vector(768),
    fused_embedding    vector(768)      NOT NULL,
    flag_count         INT              NOT NULL DEFAULT 0,
    last_flag_reason   VARCHAR(160)     NOT NULL DEFAULT '',
    status             VARCHAR(15)      NOT NULL DEFAULT 'open'
                       CHECK (status IN ('open', 'claimed', 'returned', 'archived')),
    created_at         TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_items_type_status ON items(type, status);
CREATE INDEX idx_items_reporter_id ON items(reporter_id);
CREATE INDEX idx_items_flagged     ON items(flag_count DESC) WHERE flag_count > 0;
CREATE INDEX idx_items_fused_hnsw  ON items USING hnsw (fused_embedding vector_cosine_ops);

CREATE TABLE item_questions (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id       UUID         NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    question_text VARCHAR(200) NOT NULL,
    expected_hint VARCHAR(200) NOT NULL,
    sort_order    SMALLINT     NOT NULL DEFAULT 1
);
CREATE INDEX idx_item_questions_item_id ON item_questions(item_id);

CREATE TABLE claims (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id     UUID        NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    claimant_id UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    attempt_no  SMALLINT    NOT NULL CHECK (attempt_no BETWEEN 1 AND 2),
    status      VARCHAR(15) NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'rejected', 'completed', 'expired', 'cancelled')),
    meetup_note TEXT,
    review_note TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ,
    UNIQUE (item_id, claimant_id, attempt_no)
);
CREATE INDEX idx_claims_item_status     ON claims(item_id, status);
CREATE INDEX idx_claims_claimant_status ON claims(claimant_id, status);
CREATE UNIQUE INDEX uq_claims_one_approved_per_item
    ON claims(item_id) WHERE status = 'approved';

CREATE TABLE claim_answers (
    claim_id    UUID NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES item_questions(id) ON DELETE CASCADE,
    answer_text TEXT NOT NULL,
    PRIMARY KEY (claim_id, question_id)
);

CREATE TABLE handover_tickets (
    id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_id       UUID        NOT NULL UNIQUE REFERENCES claims(id) ON DELETE CASCADE,
    short_code     VARCHAR(16) NOT NULL UNIQUE,
    nonce          CHAR(32)    NOT NULL,
    signature_hmac CHAR(64)    NOT NULL,
    expires_at     TIMESTAMPTZ NOT NULL,
    used_at        TIMESTAMPTZ,
    verified_by    UUID        REFERENCES users(id),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_handover_active_expiry ON handover_tickets(expires_at) WHERE used_at IS NULL;

CREATE TABLE audit_logs (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id   UUID        REFERENCES users(id) ON DELETE SET NULL,
    action     VARCHAR(60) NOT NULL,
    entity     VARCHAR(30) NOT NULL,
    entity_id  UUID,
    ip_address VARCHAR(45) NOT NULL DEFAULT '',
    metadata   JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS handover_tickets;
DROP TABLE IF EXISTS claim_answers;
DROP TABLE IF EXISTS claims;
DROP TABLE IF EXISTS item_questions;
DROP TABLE IF EXISTS items;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS users;
-- +goose StatementEnd
