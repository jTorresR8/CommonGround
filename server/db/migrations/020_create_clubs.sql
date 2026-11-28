CREATE TABLE clubs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    manager_user_id BIGINT UNSIGNED NOT NULL,
    directory_organization_id VARCHAR(64) NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,
    meeting_details TEXT NULL,
    contact_email VARCHAR(254) NULL,
    announcement TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    UNIQUE KEY uq_clubs_directory_organization (directory_organization_id),
    KEY idx_clubs_manager (manager_user_id),
    CONSTRAINT fk_clubs_manager
        FOREIGN KEY (manager_user_id) REFERENCES users(id),
    CONSTRAINT chk_clubs_name
        CHECK (CHAR_LENGTH(TRIM(name)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE club_interests (
    club_id BIGINT UNSIGNED NOT NULL,
    interest_id BIGINT UNSIGNED NOT NULL,

    PRIMARY KEY (club_id, interest_id),
    KEY idx_club_interests_interest (interest_id),
    CONSTRAINT fk_club_interests_club
        FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
    CONSTRAINT fk_club_interests_interest
        FOREIGN KEY (interest_id) REFERENCES interests(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE club_memberships (
    club_id BIGINT UNSIGNED NOT NULL,
    profile_id BIGINT UNSIGNED NOT NULL,
    joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (club_id, profile_id),
    KEY idx_club_memberships_profile (profile_id),
    CONSTRAINT fk_club_memberships_club
        FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
    CONSTRAINT fk_club_memberships_profile
        FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;