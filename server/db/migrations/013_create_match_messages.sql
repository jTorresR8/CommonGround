CREATE TABLE match_messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    match_id BIGINT UNSIGNED NOT NULL,
    sender_profile_id BIGINT UNSIGNED NOT NULL,
    client_message_id CHAR(36)
        CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    body VARCHAR(2000) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    PRIMARY KEY (id),

    UNIQUE KEY uq_messages_retry (
        sender_profile_id,
        client_message_id
    ),

    KEY idx_messages_history (match_id, id),

    CONSTRAINT fk_messages_match
        FOREIGN KEY (match_id) REFERENCES profile_matches(id),

    CONSTRAINT fk_messages_sender
        FOREIGN KEY (sender_profile_id) REFERENCES profiles(id),

    CONSTRAINT chk_messages_body
        CHECK (CHAR_LENGTH(TRIM(body)) BETWEEN 1 AND 2000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;