CREATE TABLE profiles (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,

    mode ENUM(
        'dating',
        'friends',
        'study_buddy',
        'organizations'
    ) NOT NULL,

    display_name VARCHAR(100) NOT NULL,
    bio TEXT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_profiles_user_mode (user_id, mode),

    CONSTRAINT fk_profiles_user
        FOREIGN KEY (user_id)
        REFERENCES users(id),

    CONSTRAINT chk_profiles_display_name
        CHECK (CHAR_LENGTH(TRIM(display_name)) > 0),

    CONSTRAINT chk_profiles_active
        CHECK (is_active IN (0, 1))
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
