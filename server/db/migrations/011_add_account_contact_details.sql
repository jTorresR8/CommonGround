ALTER TABLE user_details
    ADD COLUMN display_name VARCHAR(100) NULL,
    ADD COLUMN phone_number VARCHAR(32) NULL,

    ADD CONSTRAINT chk_account_display_name
        CHECK (
            display_name IS NULL
            OR CHAR_LENGTH(TRIM(display_name)) BETWEEN 1 AND 100
        ),

    ADD CONSTRAINT chk_account_phone_number
        CHECK (
            phone_number IS NULL
            OR CHAR_LENGTH(TRIM(phone_number)) BETWEEN 1 AND 32
        );