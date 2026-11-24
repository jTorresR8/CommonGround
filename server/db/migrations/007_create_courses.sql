CREATE TABLE courses (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    institution_code VARCHAR(32) NOT NULL,
    course_code VARCHAR(16) NOT NULL,
    title VARCHAR(512) NOT NULL,
    credits VARCHAR(120) NOT NULL,
    description TEXT NOT NULL,
    details TEXT NOT NULL,
    catalog_year VARCHAR(16) NOT NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    PRIMARY KEY (id),

    UNIQUE KEY uq_courses_institution_code (
        institution_code,
        course_code
    ),

    CONSTRAINT chk_courses_code
        CHECK (CHAR_LENGTH(TRIM(course_code)) > 0),

    CONSTRAINT chk_courses_title
        CHECK (CHAR_LENGTH(TRIM(title)) > 0)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
