CREATE TABLE social_connections (
    user_id BIGINT UNSIGNED NOT NULL,
    provider VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
    provider_account_id VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    display_name VARCHAR(255) NULL,

    PRIMARY KEY (user_id, provider),
    UNIQUE KEY uq_social_provider_account (provider, provider_account_id),
    CONSTRAINT fk_social_connections_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
