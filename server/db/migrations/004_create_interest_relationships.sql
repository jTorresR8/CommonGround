CREATE TABLE interest_relationships (
    parent_id BIGINT UNSIGNED NOT NULL,
    child_id BIGINT UNSIGNED NOT NULL,

    PRIMARY KEY (parent_id, child_id),

    KEY idx_interest_relationships_child (child_id),

    CONSTRAINT fk_interest_relationships_parent
        FOREIGN KEY (parent_id)
        REFERENCES interests(id),

    CONSTRAINT fk_interest_relationships_child
        FOREIGN KEY (child_id)
        REFERENCES interests(id),

    CONSTRAINT chk_interest_relationships_not_self
        CHECK (parent_id <> child_id)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
