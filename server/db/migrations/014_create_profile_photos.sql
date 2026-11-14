CREATE TABLE profile_photos (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    profile_id BIGINT UNSIGNED NOT NULL,
    storage_key VARCHAR(80)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    position TINYINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_photo_storage (storage_key),
    UNIQUE KEY uq_photo_position (profile_id, position),

    CONSTRAINT fk_photos_profile
        FOREIGN KEY (profile_id) REFERENCES profiles(id),

    CONSTRAINT chk_photo_position
        CHECK (position BETWEEN 1 AND 9)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;