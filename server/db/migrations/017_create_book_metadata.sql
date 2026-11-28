CREATE TABLE book_metadata (
    interest_id BIGINT UNSIGNED NOT NULL,
    authors_json LONGTEXT NOT NULL,
    first_publish_year SMALLINT UNSIGNED NULL,
    image_url VARCHAR(2048) NULL,
    updated_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (interest_id),

    CONSTRAINT fk_book_metadata_interest
        FOREIGN KEY (interest_id)
        REFERENCES interests(id)
        ON DELETE CASCADE,

    CONSTRAINT chk_book_metadata_authors
        CHECK (JSON_VALID(authors_json))
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;