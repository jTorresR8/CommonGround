-- Facts about the person, shared across their profiles.
CREATE TABLE user_details (
    user_id BIGINT UNSIGNED NOT NULL,
    birth_date DATE NULL,
    gender ENUM('man', 'woman', 'other') NULL,

    latitude DECIMAL(9,6) NULL,
    longitude DECIMAL(9,6) NULL,

    -- NULL means the person has not disclosed the habit.
    drinks BOOLEAN NULL,
    smokes BOOLEAN NULL,

    PRIMARY KEY (user_id),

    CONSTRAINT fk_user_details_user
        FOREIGN KEY (user_id) REFERENCES users(id),

    CONSTRAINT chk_user_details_latitude
        CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),

    CONSTRAINT chk_user_details_longitude
        CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),

    CONSTRAINT chk_user_details_location_pair
        CHECK (
            (latitude IS NULL AND longitude IS NULL)
            OR
            (latitude IS NOT NULL AND longitude IS NOT NULL)
        ),

    CONSTRAINT chk_user_details_drinks
        CHECK (drinks IS NULL OR drinks IN (0, 1)),

    CONSTRAINT chk_user_details_smokes
        CHECK (smokes IS NULL OR smokes IN (0, 1))
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;


-- Each profile gets its own discovery preferences.
CREATE TABLE profile_discovery_settings (
    profile_id BIGINT UNSIGNED NOT NULL,

    gender_preference ENUM('men', 'women', 'everyone')
        NOT NULL DEFAULT 'everyone',

    min_age SMALLINT UNSIGNED NULL,
    max_age SMALLINT UNSIGNED NULL,
    max_distance_miles DECIMAL(8,2) NULL,

    drinking_preference ENUM('any', 'yes', 'no')
        NOT NULL DEFAULT 'any',

    smoking_preference ENUM('any', 'yes', 'no')
        NOT NULL DEFAULT 'any',

    min_compatibility TINYINT UNSIGNED NOT NULL DEFAULT 0,

    PRIMARY KEY (profile_id),

    CONSTRAINT fk_discovery_profile
        FOREIGN KEY (profile_id) REFERENCES profiles(id),

    CONSTRAINT chk_discovery_min_age
        CHECK (min_age IS NULL OR min_age > 0),

    CONSTRAINT chk_discovery_max_age
        CHECK (max_age IS NULL OR max_age > 0),

    CONSTRAINT chk_discovery_age_range
        CHECK (
            min_age IS NULL
            OR max_age IS NULL
            OR min_age <= max_age
        ),

    CONSTRAINT chk_discovery_distance
    CHECK (
        max_distance_miles IS NULL
        OR max_distance_miles > 0
    ),

    CONSTRAINT chk_discovery_compatibility
        CHECK (min_compatibility BETWEEN 0 AND 100)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;


-- Interests that can bypass the compatibility threshold.
-- They never bypass hard eligibility filters.
CREATE TABLE profile_interest_overrides (
    profile_id BIGINT UNSIGNED NOT NULL,
    interest_id BIGINT UNSIGNED NOT NULL,

    PRIMARY KEY (profile_id, interest_id),

    CONSTRAINT fk_override_profile
        FOREIGN KEY (profile_id) REFERENCES profiles(id),

    CONSTRAINT fk_override_interest
        FOREIGN KEY (interest_id) REFERENCES interests(id)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;


-- Initialize settings for existing accounts and test profiles.
INSERT INTO user_details (user_id)
SELECT id FROM users;

INSERT INTO profile_discovery_settings (profile_id)
SELECT id FROM profiles;
