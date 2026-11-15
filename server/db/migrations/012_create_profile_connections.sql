-- A Connect choice is directional: one profile likes another.
CREATE TABLE profile_connections (
    profile_id BIGINT UNSIGNED NOT NULL,
    target_profile_id BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (profile_id, target_profile_id),
    KEY idx_connections_target (target_profile_id, profile_id),

    CONSTRAINT fk_connections_profile
        FOREIGN KEY (profile_id) REFERENCES profiles(id),

    CONSTRAINT fk_connections_target
        FOREIGN KEY (target_profile_id) REFERENCES profiles(id),

    CONSTRAINT chk_connections_not_self
        CHECK (profile_id <> target_profile_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;


-- Store a mutual match once, with the smaller profile ID first.
CREATE TABLE profile_matches (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    profile_low_id BIGINT UNSIGNED NOT NULL,
    profile_high_id BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at DATETIME(6) NULL,

    PRIMARY KEY (id),
    UNIQUE KEY uq_matches_pair (profile_low_id, profile_high_id),
    KEY idx_matches_high (profile_high_id),

    CONSTRAINT fk_matches_low
        FOREIGN KEY (profile_low_id) REFERENCES profiles(id),

    CONSTRAINT fk_matches_high
        FOREIGN KEY (profile_high_id) REFERENCES profiles(id),

    CONSTRAINT chk_matches_order
        CHECK (profile_low_id < profile_high_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;