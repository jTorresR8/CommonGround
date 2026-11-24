CREATE TABLE interest_sources (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    interest_id BIGINT UNSIGNED NOT NULL,
    source_name VARCHAR(50) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    external_id VARCHAR(191) NOT NULL,

    PRIMARY KEY (id),

    UNIQUE KEY uq_interest_sources_external (
        source_name,
        entity_type,
        external_id
    ),

    CONSTRAINT fk_interest_sources_interest
        FOREIGN KEY (interest_id)
        REFERENCES interests(id),

    CONSTRAINT chk_interest_sources_name
        CHECK (CHAR_LENGTH(TRIM(source_name)) > 0),

    CONSTRAINT chk_interest_sources_entity
        CHECK (CHAR_LENGTH(TRIM(entity_type)) > 0),

    CONSTRAINT chk_interest_sources_external
        CHECK (CHAR_LENGTH(TRIM(external_id)) > 0)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
