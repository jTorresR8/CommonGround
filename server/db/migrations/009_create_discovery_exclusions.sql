-- Account-level blocks apply to every profile and in both directions.
CREATE TABLE user_blocks (
    blocker_user_id BIGINT UNSIGNED NOT NULL,
    blocked_user_id BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (blocker_user_id, blocked_user_id),
    KEY idx_blocks_reverse (blocked_user_id, blocker_user_id),
    CONSTRAINT fk_blocks_blocker FOREIGN KEY (blocker_user_id) REFERENCES users(id),
    CONSTRAINT fk_blocks_blocked FOREIGN KEY (blocked_user_id) REFERENCES users(id),
    CONSTRAINT chk_blocks_not_self CHECK (blocker_user_id <> blocked_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Skips are directional and per profile. expires_at is stored in UTC.
-- No default duration: the team must choose the product policy.
CREATE TABLE profile_skips (
    profile_id BIGINT UNSIGNED NOT NULL,
    skipped_profile_id BIGINT UNSIGNED NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (profile_id, skipped_profile_id),
    KEY idx_skips_expiry (profile_id, expires_at),
    CONSTRAINT fk_skips_profile FOREIGN KEY (profile_id) REFERENCES profiles(id),
    CONSTRAINT fk_skips_target FOREIGN KEY (skipped_profile_id) REFERENCES profiles(id),
    CONSTRAINT chk_skips_not_self CHECK (profile_id <> skipped_profile_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
