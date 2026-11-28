CREATE TABLE movie_metadata (
    interest_id BIGINT UNSIGNED NOT NULL,
    release_date DATE NULL,
    poster_url VARCHAR(2048) NULL,
    updated_at TIMESTAMP NOT NULL
        DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (interest_id),

    CONSTRAINT fk_movie_metadata_interest
        FOREIGN KEY (interest_id)
        REFERENCES interests(id)
        ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;