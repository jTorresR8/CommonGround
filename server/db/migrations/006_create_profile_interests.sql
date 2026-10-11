CREATE TABLE profile_interests (
    profile_id BIGINT UNSIGNED NOT NULL,
    interest_id BIGINT UNSIGNED NOT NULL,
    rank_position INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (profile_id, interest_id),

    KEY idx_profile_interests_interest (interest_id),

    CONSTRAINT fk_profile_interests_profile
        FOREIGN KEY (profile_id)
        REFERENCES profiles(id),

    CONSTRAINT fk_profile_interests_interest
        FOREIGN KEY (interest_id)
        REFERENCES interests(id),

    CONSTRAINT chk_profile_interests_rank
        CHECK (
            rank_position IS NULL
            OR rank_position >= 1
        )
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
