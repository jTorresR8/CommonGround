const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const requireCsrf = require('../middleware/requireCsrf');
const { loadMatchingProfiles, loadMatchingCatalog } = require('../services/matching-data');
const { discoverProfiles, addProfileDetails } = require('../services/discovery');
const { importMovie } = require('../services/import-movie');
const { importArtist } = require('../services/import-artist');
const { importBook } = require('../services/import-book');
const { deletePhoto } = require('../services/profile-photo-storage');

const MODES = new Set([
  'dating',
  'friends',
  'study_buddy',
  'organizations',
]);

module.exports = function createProfileRoutes(pool) {
  const router = express.Router();

  router.use(requireAuth);
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

    router.put('/location', requireCsrf, async (req, res, next) => {
      const body = req.body;

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some(
          (key) => !['latitude', 'longitude'].includes(key),
        ) ||
        !Number.isFinite(body.latitude) ||
        !Number.isFinite(body.longitude) ||
        body.latitude < -90 ||
        body.latitude > 90 ||
        body.longitude < -180 ||
        body.longitude > 180
      ) {
        return res.status(400).json({
          error: 'Provide valid location coordinates.',
        });
      }

      try {
        await pool.execute(
          `INSERT INTO user_details (user_id, latitude, longitude)
          VALUES (?, ?, ?)
          ON DUPLICATE KEY UPDATE
            latitude = VALUES(latitude),
            longitude = VALUES(longitude)`,
          [
            req.session.userId,
            body.latitude,
            body.longitude,
          ],
        );

        res.json({ locationSaved: true });
      } catch (error) {
        next(error);
      }
    });

  router.get('/details', async (req, res, next) => {
    try {
      const [rows] = await pool.execute(
        `SELECT
           u.email,
           d.display_name AS displayName,
           d.phone_number AS phoneNumber,
           d.profile_email AS profileEmail,
           DATE_FORMAT(d.birth_date, '%Y-%m-%d') AS birthDate,
           TIMESTAMPDIFF(YEAR, d.birth_date, CURDATE()) AS age,
           d.gender,
           d.smokes,
           d.drinks
         FROM users u
         LEFT JOIN user_details d ON d.user_id = u.id
         WHERE u.id = ?`,
        [req.session.userId],
      );

      if (!rows.length) {
        return res.status(404).json({
          error: 'Account not found.',
        });
      }

      res.json({
        details: {
          email: rows[0].email,
          displayName: rows[0].displayName ?? null,
          phoneNumber: rows[0].phoneNumber ?? null,
          profileEmail: rows[0].profileEmail ?? null,
          birthDate: rows[0].birthDate ?? null,
          age: rows[0].age ?? null,
          gender: rows[0].gender ?? null,
          smokes: rows[0].smokes == null
            ? null
            : Boolean(rows[0].smokes),
          drinks: rows[0].drinks == null
            ? null
            : Boolean(rows[0].drinks),
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/', async (req, res, next) => {
    try {
      const [profiles] = await pool.execute(
                `SELECT
           CAST(p.id AS CHAR) AS id,
           p.mode,
           COALESCE(d.display_name, p.display_name) AS displayName,
           p.bio,
           p.is_active AS isActive
         FROM profiles p
         LEFT JOIN user_details d ON d.user_id = p.user_id
         WHERE p.user_id = ?
         ORDER BY p.id`,
        [req.session.userId],
      );
      res.json({ profiles });
    } catch (error) {
      next(error);
    }
  });

  router.put('/details', requireCsrf, async (req, res, next) => {
    const body = req.body;

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some(
      (key) => ![
        'gender',
        'displayName',
        'phoneNumber',
        'profileEmail',
        'birthDate',
        'smokes',
        'drinks',
      ].includes(key),
      ) ||
      !['man', 'woman', 'other'].includes(body.gender)
    ) {
      return res.status(400).json({
        error: 'Provide valid account details and choose a gender.',
      });
    }

    const hasName = Object.hasOwn(body, 'displayName');
    const hasPhone = Object.hasOwn(body, 'phoneNumber');
    const hasProfileEmail = Object.hasOwn(body, 'profileEmail');
    const hasBirthDate = Object.hasOwn(body, 'birthDate');
    const hasSmokes = Object.hasOwn(body, 'smokes');
    const hasDrinks = Object.hasOwn(body, 'drinks');

    for (const field of ['smokes', 'drinks']) {
      if (
        Object.hasOwn(body, field) &&
        body[field] !== null &&
        typeof body[field] !== 'boolean'
      ) {
        return res.status(400).json({
          error: `${field} must be true, false, or null.`,
        });
      }
    }

    if (
      hasName &&
      (
        typeof body.displayName !== 'string' ||
        !body.displayName.trim() ||
        body.displayName.trim().length > 100
      )
    ) {
      return res.status(400).json({
        error: 'Display name must contain 1–100 characters.',
      });
    }

    if (
      hasPhone &&
      (
        typeof body.phoneNumber !== 'string' ||
        body.phoneNumber.trim().length > 32
      )
    ) {
      return res.status(400).json({
        error: 'Phone number must be no longer than 32 characters.',
      });
    }

    if (
      hasProfileEmail &&
      (
        typeof body.profileEmail !== 'string' ||
        body.profileEmail.trim().length > 254 ||
        (body.profileEmail.trim() &&
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.profileEmail.trim()))
      )
    ) {
      return res.status(400).json({
        error: 'Provide a valid public email address.',
      });
    }

    if (hasBirthDate && body.birthDate !== null) {
      const value = body.birthDate;
      const date = typeof value === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? new Date(`${value}T00:00:00.000Z`)
        : null;

      if (
        !date ||
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value
      ) {
        return res.status(400).json({
          error: 'Provide a valid birth date.',
        });
      }

      const today = new Date();
      let age = today.getUTCFullYear() - date.getUTCFullYear();

      if (
        today.getUTCMonth() < date.getUTCMonth() ||
        (
          today.getUTCMonth() === date.getUTCMonth() &&
          today.getUTCDate() < date.getUTCDate()
        )
      ) {
        age -= 1;
      }

      if (age < 13 || age > 120) {
        return res.status(400).json({
          error: 'Age must be between 13 and 120.',
        });
      }
    }

    const displayName = hasName ? body.displayName.trim() : null;
    const phoneNumber = hasPhone
      ? body.phoneNumber.trim() || null
      : null;
    const profileEmail = hasProfileEmail
      ? body.profileEmail.trim() || null
      : null;
    const birthDate = hasBirthDate ? body.birthDate : null;

    try {
      await pool.execute(
        `INSERT INTO user_details
           (
             user_id, gender, display_name, phone_number,
             profile_email, birth_date, smokes, drinks
           )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           gender = VALUES(gender),
           display_name = IF(?, VALUES(display_name), display_name),
           phone_number = IF(?, VALUES(phone_number), phone_number),
           profile_email = IF(?, VALUES(profile_email), profile_email),
           birth_date = IF(?, VALUES(birth_date), birth_date),
           smokes = IF(?, VALUES(smokes), smokes),
           drinks = IF(?, VALUES(drinks), drinks)`,
          [
            req.session.userId,
            body.gender,
            displayName,
            phoneNumber,
            profileEmail,
            birthDate,
            hasSmokes ? body.smokes : null,
            hasDrinks ? body.drinks : null,
            hasName,
            hasPhone,
            hasProfileEmail,
            hasBirthDate,
            hasSmokes,
            hasDrinks,
          ],
      );

      const [rows] = await pool.execute(
        `SELECT
           u.email,
           d.display_name AS displayName,
           d.phone_number AS phoneNumber,
           d.profile_email AS profileEmail,
           DATE_FORMAT(d.birth_date, '%Y-%m-%d') AS birthDate,
           TIMESTAMPDIFF(YEAR, d.birth_date, CURDATE()) AS age,
           d.gender,
           d.smokes,
           d.drinks
         FROM users u
         JOIN user_details d ON d.user_id = u.id
         WHERE u.id = ?`,
        [req.session.userId],
      );

      res.json({
        details: {
          ...rows[0],
          smokes: rows[0].smokes == null
            ? null
            : Boolean(rows[0].smokes),
          drinks: rows[0].drinks == null
            ? null
            : Boolean(rows[0].drinks),
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', requireCsrf, async (req, res, next) => {
    const body = req.body;
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some(
        (key) => !['mode', 'displayName'].includes(key),
      ) ||
      !MODES.has(body.mode)
    ) {
      return res.status(400).json({
        error: 'Choose a valid profile mode.',
      });
    }

    let connection;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();
        const [accountRows] = await connection.execute(
        `SELECT display_name AS displayName
         FROM user_details
         WHERE user_id = ?
         FOR UPDATE`,
        [req.session.userId],
      );

      const sharedName = accountRows[0]?.displayName?.trim();

      if (!sharedName) {
        await connection.rollback();

        return res.status(422).json({
          error: 'Save your display name in General before creating a profile.',
        });
      }
      await connection.execute(
        `INSERT INTO profiles (user_id, mode, display_name) VALUES (?, ?, ?)`,
                [req.session.userId, body.mode, sharedName],
      );

      // Read BIGINT IDs as strings to preserve their precision.
      const [rows] = await connection.execute(
        `SELECT CAST(id AS CHAR) AS id, mode, display_name AS displayName
         FROM profiles WHERE user_id = ? AND mode = ?`,
        [req.session.userId, body.mode],
      );
      const profile = rows[0];

      await connection.execute(
        'INSERT INTO profile_discovery_settings (profile_id) VALUES (?)',
        [profile.id],
      );
      await connection.execute(
        `INSERT INTO user_details (user_id) VALUES (?)
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)`,
        [req.session.userId],
      );

      await connection.commit();
      res.status(201).json({ profile });
    } catch (error) {
      if (connection) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          return next(rollbackError);
        }
      }
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          error: 'You already have a profile for that mode.',
        });
      }
      next(error);
    } finally {
      if (connection) connection.release();
    }
  });

    // Check ownership before accessing a profile's saved interests.
  router.param('profileId', async (req, res, next, profileId) => {
    if (!/^[1-9]\d{0,19}$/.test(profileId)) {
      return res.status(400).json({ error: 'Invalid profile ID.' });
    }

    try {
      const [rows] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, mode
         FROM profiles
         WHERE id = ? AND user_id = ?`,
        [profileId, req.session.userId],
      );

      if (!rows.length) {
        return res.status(404).json({ error: 'Profile not found.' });
      }

      req.ownedProfileMode = rows[0].mode;

      next();
    } catch (error) {
      next(error);
    }
  });

  router.post('/:targetProfileId/report', requireCsrf, async (req, res, next) => {
    const { reason, comment } = req.body || {};
    if (
      typeof reason !== 'string' ||
      !reason.trim() ||
      reason.trim().length > 255 ||
      typeof comment !== 'string' ||
      comment.trim().length > 2000
    ) {
      return res.status(400).json({ error: 'Provide a report reason and optional comment.' });
    }
    try {
      const [profiles] = await pool.execute(
        'SELECT user_id FROM profiles WHERE id = ? AND user_id <> ?',
        [req.params.targetProfileId, req.session.userId],
      );
      if (!profiles.length) return res.status(404).json({ error: 'Profile not found.' });
      await pool.execute(
        `INSERT INTO profile_reports (profile_id, reporter_user_id, reason, comment)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE reason = VALUES(reason), comment = VALUES(comment), status = 'open', reviewed_at = NULL`,
        [
          req.params.targetProfileId,
          req.session.userId,
          reason.trim(),
          comment.trim() || null,
        ],
      );
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:profileId', requireCsrf, async (req, res, next) => {
    let connection;
    let committed = false;
    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();

      const [ownedProfiles] = await connection.execute(
        `SELECT id FROM profiles
         WHERE id = ? AND user_id = ?
         FOR UPDATE`,
        [req.params.profileId, req.session.userId],
      );

      if (!ownedProfiles.length) {
        await connection.rollback();
        return res.status(404).json({
          error: 'Profile unavailable.',
        });
      }

      const [photos] = await connection.execute(
        `SELECT storage_key AS storageKey
         FROM profile_photos
         WHERE profile_id = ?
         FOR UPDATE`,
        [req.params.profileId],
      );

      const [matches] = await connection.execute(
        `SELECT id
         FROM profile_matches
         WHERE profile_low_id = ? OR profile_high_id = ?`,
        [req.params.profileId, req.params.profileId],
      );
      const matchIds = matches.map((match) => match.id);

      if (matchIds.length) {
        const placeholders = matchIds.map(() => '?').join(', ');
        await connection.execute(
          `DELETE FROM match_messages WHERE match_id IN (${placeholders})`,
          matchIds,
        );
        await connection.execute(
          `DELETE FROM profile_matches WHERE id IN (${placeholders})`,
          matchIds,
        );
      }

      await connection.execute(
        `DELETE FROM profile_connections
         WHERE profile_id = ? OR target_profile_id = ?`,
        [req.params.profileId, req.params.profileId],
      );
      await connection.execute(
        `DELETE FROM profile_skips
         WHERE profile_id = ? OR skipped_profile_id = ?`,
        [req.params.profileId, req.params.profileId],
      );
      await connection.execute(
        'DELETE FROM profile_interest_overrides WHERE profile_id = ?',
        [req.params.profileId],
      );
      await connection.execute(
        'DELETE FROM profile_discovery_settings WHERE profile_id = ?',
        [req.params.profileId],
      );
      await connection.execute(
        'DELETE FROM profile_interests WHERE profile_id = ?',
        [req.params.profileId],
      );
      await connection.execute(
        'DELETE FROM profile_photos WHERE profile_id = ?',
        [req.params.profileId],
      );
      await connection.execute(
        'DELETE FROM profiles WHERE id = ? AND user_id = ?',
        [req.params.profileId, req.session.userId],
      );

      await connection.commit();
      committed = true;

      for (const photo of photos) {
        try {
          await deletePhoto(photo.storageKey);
        } catch (cleanupError) {
          console.error(
            'Deleted profile photo cleanup failed:',
            cleanupError.code ?? cleanupError.name,
          );
        }
      }

      res.status(204).end();
    } catch (error) {
      if (connection && !committed) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          return next(rollbackError);
        }
      }
      next(error);
    } finally {
      if (connection) connection.release();
    }
  });

  router.patch('/:profileId/status', requireCsrf, async (req, res, next) => {
    const body = req.body;

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => key !== 'isActive') ||
      typeof body.isActive !== 'boolean'
    ) {
      return res.status(400).json({
        error: 'Choose whether this profile is active.',
      });
    }

    try {
      await pool.execute(
        `UPDATE profiles
         SET is_active = ?
         WHERE id = ? AND user_id = ?`,
        [
          body.isActive ? 1 : 0,
          req.params.profileId,
          req.session.userId,
        ],
      );

      res.json({ isActive: body.isActive });
    } catch (error) {
      next(error);
    }
  });

  router.put('/:profileId/bio', requireCsrf, async (req, res, next) => {
    const bio = req.body?.bio;
    if (req.ownedProfileMode === 'organizations') {
      return res.status(400).json({ error: 'Select a personal profile to edit its bio.' });
    }
    if (typeof bio !== 'string' || Buffer.byteLength(bio.trim(), 'utf8') > 65535) {
      return res.status(400).json({ error: 'Enter a shorter text bio.' });
    }
    try {
      await pool.execute('UPDATE profiles SET bio = ? WHERE id = ? AND user_id = ?',
        [bio.trim() || null, req.params.profileId, req.session.userId]);
      return res.sendStatus(204);
    } catch (error) {
      return next(error);
    }
  });

  router.get('/:profileId/matches', async (req, res, next) => {
    try {
      const [matches] = await pool.execute(
        `SELECT
           CAST(m.id AS CHAR) AS matchId,
           CAST(other.id AS CHAR) AS profileId,
           other.bio,
           TIMESTAMPDIFF(YEAR, d.birth_date, CURDATE()) AS age,
           COALESCE(d.display_name, other.display_name) AS displayName,
           other.mode,
           m.created_at AS matchedAt
         FROM profile_matches m
         JOIN profiles mine
           ON mine.id = ?
         JOIN profiles other
           ON other.id = CASE
             WHEN m.profile_low_id = mine.id
               THEN m.profile_high_id
             ELSE m.profile_low_id
           END
         LEFT JOIN user_details d
           ON d.user_id = other.user_id
         WHERE mine.user_id = ?
           AND (m.profile_low_id = mine.id
                OR m.profile_high_id = mine.id)
           AND m.ended_at IS NULL
           AND NOT EXISTS (
             SELECT 1 FROM user_blocks b
             WHERE (b.blocker_user_id = mine.user_id
                    AND b.blocked_user_id = other.user_id)
                OR (b.blocker_user_id = other.user_id
                    AND b.blocked_user_id = mine.user_id)
           )
         ORDER BY m.created_at DESC, m.id DESC`,
        [req.params.profileId, req.session.userId],
      );

      if (!matches.length) return res.json({ matches });
      const profiles = await loadMatchingProfiles(pool, [req.params.profileId, ...matches.map(match => match.profileId)]);
      const viewer = profiles.get(req.params.profileId);
      if (!viewer) return res.sendStatus(404);
      const { compare, interestDetails } = await loadMatchingCatalog(pool);
      const scored = matches.filter(match => profiles.has(match.profileId)).map(match => ({
        ...match,
        score: compare(viewer.selectedSlugs, profiles.get(match.profileId).selectedSlugs).score,
      }));
      res.json({ matches: await addProfileDetails(pool, scored, viewer, profiles, interestDetails) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:profileId/conversations', async (req, res, next) => {
    try {
      const [conversations] = await pool.execute(
        `SELECT
           CAST(m.id AS CHAR) AS matchId,
           CAST(other.id AS CHAR) AS profileId,
           COALESCE(d.display_name, other.display_name) AS displayName,
           other.mode,
           last_message.body AS lastMessage,
           last_message.created_at AS lastMessageAt,
           CAST(last_message.sender_profile_id AS CHAR)
             AS lastSenderProfileId
         FROM profile_matches m
         JOIN profiles mine
           ON mine.id = ?
         JOIN profiles other
           ON other.id = CASE
             WHEN m.profile_low_id = mine.id
               THEN m.profile_high_id
             ELSE m.profile_low_id
           END
         LEFT JOIN user_details d
           ON d.user_id = other.user_id
         JOIN match_messages last_message
           ON last_message.id = (
             SELECT MAX(mm.id)
             FROM match_messages mm
             WHERE mm.match_id = m.id
           )
         WHERE mine.user_id = ?
           AND (m.profile_low_id = mine.id
                OR m.profile_high_id = mine.id)
           AND m.ended_at IS NULL
           AND NOT EXISTS (
             SELECT 1 FROM user_blocks b
             WHERE (b.blocker_user_id = mine.user_id
                    AND b.blocked_user_id = other.user_id)
                OR (b.blocker_user_id = other.user_id
                    AND b.blocked_user_id = mine.user_id)
           )
         ORDER BY last_message.created_at DESC, last_message.id DESC`,
        [req.params.profileId, req.session.userId],
      );

      res.json({ conversations });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:profileId/preferences', async (req, res, next) => {

    try {
      const [rows] = await pool.execute(
        `SELECT
           gender_preference AS genderPreference,
           smoking_preference AS smokingPreference,
           drinking_preference AS drinkingPreference,
           min_age AS minAge,
           max_age AS maxAge,
           max_distance_miles AS maxDistanceMiles
         FROM profile_discovery_settings
         WHERE profile_id = ?`,
        [req.params.profileId],
      );

      res.json({
        preferences: rows[0] ?? {
          genderPreference: 'everyone',
          smokingPreference: 'any',
          drinkingPreference: 'any',
          minAge: null,
          maxAge: null,
          maxDistanceMiles: null,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.put(
    '/:profileId/preferences',
    requireCsrf,
    async (req, res, next) => {

      const body = req.body;
      const lifestyleAllowed = ['dating', 'friends'].includes(
        req.ownedProfileMode,
      );
      const allowedFields = ['maxDistanceMiles'];

      if (req.ownedProfileMode !== 'organizations') {
        allowedFields.push('genderPreference');
      }

      if (lifestyleAllowed) {
        allowedFields.push(
          'smokingPreference',
          'drinkingPreference',
          'minAge',
          'maxAge',
        );
      }

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).length === 0 ||
        Object.keys(body).some((key) => !allowedFields.includes(key))
      ) {
        return res.status(400).json({
          error: 'Provide valid profile preferences.',
        });
      }

      const hasGender = Object.hasOwn(body, 'genderPreference');
      const hasSmoking = Object.hasOwn(body, 'smokingPreference');
      const hasDrinking = Object.hasOwn(body, 'drinkingPreference');
      const hasDistance = Object.hasOwn(body, 'maxDistanceMiles');

      if (
        hasDistance &&
        body.maxDistanceMiles !== null &&
        (
          !Number.isInteger(body.maxDistanceMiles) ||
          body.maxDistanceMiles < 1 ||
          body.maxDistanceMiles > 100
        )
      ) {
        return res.status(400).json({
          error: 'Distance must be between 1 and 100 miles, or null for no limit.',
        });
      }


      const hasMinAge = Object.hasOwn(body, 'minAge');
      const hasMaxAge = Object.hasOwn(body, 'maxAge');
      const hasAgeRange = hasMinAge && hasMaxAge;

      if (
        hasMinAge !== hasMaxAge ||
        (
          hasAgeRange &&
          (
            (
              body.minAge !== null &&
              (!Number.isInteger(body.minAge) ||
                body.minAge < 18 ||
                body.minAge > 120)
            ) ||
            (
              body.maxAge !== null &&
              (!Number.isInteger(body.maxAge) ||
                body.maxAge < 18 ||
                body.maxAge > 120)
            ) ||
            (
              body.minAge !== null &&
              body.maxAge !== null &&
              body.minAge > body.maxAge
            )
          )
        )
      ) {
        return res.status(400).json({
          error: 'Provide both age limits, using null for no limit. Ages must be between 18 and 120, with minimum no greater than maximum.',
        });
      }

      if (
        (hasGender &&
          !['men', 'women', 'everyone'].includes(body.genderPreference)) ||
        (hasSmoking &&
          !['any', 'yes', 'no'].includes(body.smokingPreference)) ||
        (hasDrinking &&
          !['any', 'yes', 'no'].includes(body.drinkingPreference))
      ) {
        return res.status(400).json({
          error: 'Choose valid preference options.',
        });
      }

      try {
        await pool.execute(
          `INSERT INTO profile_discovery_settings
            (
              profile_id, gender_preference,
              smoking_preference, drinking_preference,
              min_age, max_age, max_distance_miles
            )
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON DUPLICATE KEY UPDATE
            gender_preference = IF(
              ?, VALUES(gender_preference), gender_preference
            ),
            smoking_preference = IF(
              ?, VALUES(smoking_preference), smoking_preference
            ),
            drinking_preference = IF(
              ?, VALUES(drinking_preference), drinking_preference
            ),
            min_age = IF(?, VALUES(min_age), min_age),
            max_age = IF(?, VALUES(max_age), max_age),
            max_distance_miles = IF(
              ?, VALUES(max_distance_miles), max_distance_miles
            )`,
          [
            req.params.profileId,
            hasGender ? body.genderPreference : 'everyone',
            hasSmoking ? body.smokingPreference : 'any',
            hasDrinking ? body.drinkingPreference : 'any',
            hasAgeRange ? body.minAge : null,
            hasAgeRange ? body.maxAge : null,
            hasDistance ? body.maxDistanceMiles : null,
            hasGender,
            hasSmoking,
            hasDrinking,
            hasAgeRange,
            hasAgeRange,
            hasDistance,
          ],
        );

        const [rows] = await pool.execute(
          `SELECT
             gender_preference AS genderPreference,
             smoking_preference AS smokingPreference,
             drinking_preference AS drinkingPreference,
             min_age AS minAge,
             max_age AS maxAge,
           max_distance_miles AS maxDistanceMiles
           FROM profile_discovery_settings
           WHERE profile_id = ?`,
          [req.params.profileId],
        );

        res.json({ preferences: rows[0] });
      } catch (error) {
        next(error);
      }
    },
  );


  router.post(
    '/:profileId/decision',
    requireCsrf,
    async (req, res, next) => {
      const { targetProfileId, decision } = req.body ?? {};

      if (
        typeof targetProfileId !== 'string' ||
        !/^[1-9]\d{0,19}$/.test(targetProfileId) ||
        BigInt(targetProfileId) > 18446744073709551615n ||
        !['connect', 'skip'].includes(decision) ||
        targetProfileId === req.params.profileId
      ) {
        return res.status(400).json({
          error: 'Choose a valid profile and decision.',
        });
      }

      const profileId = req.params.profileId;
      const pair = [profileId, targetProfileId].sort((a, b) =>
        BigInt(a) < BigInt(b) ? -1 : 1,
      );

      let connection;

      try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        // Lock in a consistent order, including for simultaneous clicks.
        const lockedProfiles = [];

        for (const id of pair) {
          const [rows] = await connection.execute(
            `SELECT CAST(id AS CHAR) AS id,
                    CAST(user_id AS CHAR) AS userId,
                    mode, is_active AS isActive
             FROM profiles
             WHERE id = ?
             FOR UPDATE`,
            [id],
          );

          if (rows[0]) lockedProfiles.push(rows[0]);
        }

        const source = lockedProfiles.find((p) => p.id === profileId);
        const target = lockedProfiles.find((p) => p.id === targetProfileId);

        if (
          !source ||
          source.userId !== String(req.session.userId) ||
          !target ||
          !source.isActive ||
          !target.isActive ||
          source.userId === target.userId ||
          source.mode !== target.mode ||
          !['friends', 'dating', 'study_buddy'].includes(source.mode)
        ) {
          await connection.rollback();
          return res.status(404).json({
            error: 'This profile is unavailable.',
          });
        }

        if (source.mode === 'study_buddy') {
          const [sharedCourses] = await connection.execute(
            `SELECT 1
            FROM profile_courses mine
            JOIN profile_courses theirs
              ON theirs.course_id = mine.course_id
            WHERE mine.profile_id = ?
              AND theirs.profile_id = ?
            LIMIT 1`,
            [profileId, targetProfileId],
          );

          if (!sharedCourses.length) {
            await connection.rollback();

            return res.status(422).json({
              error: 'Study Buddy connections require at least one shared course.',
            });
          }
        }

        const [blocks] = await connection.execute(
          `SELECT 1 FROM user_blocks
           WHERE (blocker_user_id = ? AND blocked_user_id = ?)
              OR (blocker_user_id = ? AND blocked_user_id = ?)
           LIMIT 1`,
          [source.userId, target.userId, target.userId, source.userId],
        );

        if (blocks.length) {
          await connection.rollback();
          return res.status(404).json({
            error: 'This profile is unavailable.',
          });
        }

        const [existingMatches] = await connection.execute(
          `SELECT CAST(id AS CHAR) AS id, ended_at AS endedAt
           FROM profile_matches
           WHERE profile_low_id = ? AND profile_high_id = ?
           FOR UPDATE`,
          pair,
        );

        const existingMatch = existingMatches[0];

        if (existingMatch) {
          await connection.commit();

          if (existingMatch.endedAt !== null) {
            return res.status(409).json({
              error: 'This match has ended.',
            });
          }

          return res.json({
            matched: true,
            matchId: existingMatch.id,
          });
        }

        if (decision === 'skip') {
          await connection.execute(
            `DELETE FROM profile_connections
             WHERE profile_id = ? AND target_profile_id = ?`,
            [profileId, targetProfileId],
          );

          await connection.execute(
            `INSERT INTO profile_skips
               (profile_id, skipped_profile_id, expires_at)
             VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 7 DAY))
             ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)`,
            [profileId, targetProfileId],
          );

          await connection.commit();
          return res.json({ matched: false, skipped: true });
        }

        await connection.execute(
          `DELETE FROM profile_skips
           WHERE profile_id = ? AND skipped_profile_id = ?`,
          [profileId, targetProfileId],
        );

        await connection.execute(
          `INSERT INTO profile_connections (profile_id, target_profile_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE profile_id = VALUES(profile_id)`,
          [profileId, targetProfileId],
        );

        const [reciprocal] = await connection.execute(
          `SELECT 1 FROM profile_connections
           WHERE profile_id = ? AND target_profile_id = ?
           FOR UPDATE`,
          [targetProfileId, profileId],
        );

        let matchId = null;

        if (reciprocal.length) {
          await connection.execute(
            `INSERT INTO profile_matches
               (profile_low_id, profile_high_id)
             VALUES (?, ?)`,
            pair,
          );

          const [matches] = await connection.execute(
            `SELECT CAST(id AS CHAR) AS id
             FROM profile_matches
             WHERE profile_low_id = ? AND profile_high_id = ?`,
            pair,
          );

          matchId = matches[0].id;
        }

        await connection.commit();
        return res.json({
          matched: matchId !== null,
          matchId,
        });
      } catch (error) {
        if (connection) {
          try {
            await connection.rollback();
          } catch (rollbackError) {
            return next(rollbackError);
          }
        }

        next(error);
      } finally {
        if (connection) connection.release();
      }
    },
  );

  router.get('/:profileId/discovery', async (req, res, next) => {
    const rawMinimum = req.query.minimum;

    if (
      rawMinimum !== undefined &&
      (
        typeof rawMinimum !== 'string' ||
        !/^(?:100|[1-9]?\d)$/.test(rawMinimum)
      )
    ) {
      return res.status(400).json({
        error: 'Minimum compatibility must be an integer from 0 to 100.',
      });
    }

    const options = rawMinimum === undefined
      ? {}
      : { minimum: Number(rawMinimum) };

    let connection;

    try {
        connection = await pool.getConnection();

        await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ',
        );
        await connection.query('START TRANSACTION READ ONLY');

        const [owned] = await connection.execute(
          'SELECT 1 FROM profiles WHERE id = ? AND user_id = ?',
          [req.params.profileId, req.session.userId],
        );
        if (!owned.length) {
          await connection.rollback();
          return res.status(404).json({ error: 'Profile not found.' });
        }

        const discovery = await discoverProfiles(
            connection,
            req.params.profileId,
            options,
        );

        await connection.commit();
        res.set('Cache-Control', 'no-store').json(discovery);
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                return next(rollbackError)
            }
        }

        const setupErrors = [
            'Choose an active Friends, Dating, or Study Buddy profile.',
            'Add at least one course to your Study Buddy profile.',
            'Complete your gender, settings, and three interest selections first.',
        ];

        if (setupErrors.includes(error.message)) {
            return res.status(422).json({ error: error.message});
        }
        next(error);
    } finally {
        if (connection) connection.release();
    }
  });

    router.post(
    '/:profileId/interests/artist',
    requireCsrf,
    async (req, res, next) => {
      if (req.ownedProfileMode === 'organizations') {
        return res.status(400).json({ error: 'Choose a general interest for this profile.' });
      }
      const body = req.body;

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some((key) => key !== 'externalId') ||
        typeof body.externalId !== 'string' ||
        !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(body.externalId)
      ) {
        return res.status(400).json({
          error: 'Provide a valid MusicBrainz artist ID.',
        });
      }

      let connection;

      try {
        connection = await pool.getConnection();

        const interestId = await importArtist(
          connection,
          body.externalId,
        );

        await connection.execute(
          `INSERT INTO profile_interests (profile_id, interest_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE interest_id = VALUES(interest_id)`,
          [req.params.profileId, interestId],
        );

        const [rows] = await connection.execute(
          `SELECT CAST(id AS CHAR) AS id, slug, name, kind
           FROM interests WHERE id = ?`,
          [interestId],
        );

        res.json({ interest: rows[0] });
      } catch (error) {
        next(error);
      } finally {
        if (connection) connection.release();
      }
    },
  );

router.post(
    '/:profileId/interests/movie',
    requireCsrf,
    async (req, res, next) => {
      if (req.ownedProfileMode === 'organizations') {
        return res.status(400).json({ error: 'Choose a general interest for this profile.' });
      }
      const body = req.body;

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some((key) => key !== 'externalId') ||
        typeof body.externalId !== 'string' ||
        !/^[1-9]\d{0,19}$/.test(body.externalId)
      ) {
        return res.status(400).json({
          error: 'Provide a valid movie ID.',
        });
      }

      let connection;

      try {
        connection = await pool.getConnection();

        const interestId = await importMovie(
          connection,
          body.externalId,
        );

        await connection.execute(
          `INSERT INTO profile_interests (profile_id, interest_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE interest_id = VALUES(interest_id)`,
          [req.params.profileId, interestId],
        );

        const [rows] = await connection.execute(
          `SELECT CAST(id AS CHAR) AS id, slug, name, kind
           FROM interests WHERE id = ?`,
          [interestId],
        );

        res.json({ interest: rows[0] });
      } catch (error) {
        next(error);
      } finally {
        if (connection) connection.release();
      }
    },
  );

  router.post(
    '/:profileId/interests/book',
    requireCsrf,
    async (req, res, next) => {
      if (req.ownedProfileMode === 'organizations') {
        return res.status(400).json({ error: 'Choose a general interest for this profile.' });
      }
      const body = req.body;

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some((key) => key !== 'externalId') ||
        typeof body.externalId !== 'string' ||
        !/^OL\d+W$/.test(body.externalId)
      ) {
        return res.status(400).json({
          error: 'Provide a valid Open Library work ID.',
        });
      }

      let connection;

      try {
        connection = await pool.getConnection();

        const interestId = await importBook(
          connection,
          body.externalId,
        );

        await connection.execute(
          `INSERT INTO profile_interests (profile_id, interest_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE interest_id = VALUES(interest_id)`,
          [req.params.profileId, interestId],
        );

        const [rows] = await connection.execute(
          `SELECT CAST(id AS CHAR) AS id, slug, name, kind
           FROM interests WHERE id = ?`,
          [interestId],
        );

        res.json({ interest: rows[0] });
      } catch (error) {
        next(error);
      } finally {
        if (connection) connection.release();
      }
    },
  );

  router.get('/:profileId/courses', async (req, res, next) => {
    try {
      const [courses] = await pool.execute(
        `SELECT
          CAST(c.id AS CHAR) AS id,
          c.institution_code AS institutionCode,
          c.course_code AS courseCode,
          c.title,
          c.credits,
          c.catalog_year AS catalogYear
        FROM profile_courses pc
        JOIN courses c ON c.id = pc.course_id
        WHERE pc.profile_id = ?
        ORDER BY c.institution_code, c.course_code, c.id`,
        [req.params.profileId],
      );

      res.json({ courses });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:profileId/courses', requireCsrf, async (req, res, next) => {
    const body = req.body;

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => key !== 'courseId') ||
      typeof body.courseId !== 'string' ||
      !/^[1-9]\d{0,19}$/.test(body.courseId)
    ) {
      return res.status(400).json({
        error: 'Provide a valid course ID.',
      });
    }

    try {
      const [courses] = await pool.execute(
        `SELECT
          CAST(id AS CHAR) AS id,
          institution_code AS institutionCode,
          course_code AS courseCode,
          title,
          credits,
          catalog_year AS catalogYear
        FROM courses
        WHERE id = ?`,
        [body.courseId],
      );

      if (!courses.length) {
        return res.status(404).json({ error: 'Course not found.' });
      }

      await pool.execute(
        `INSERT INTO profile_courses (profile_id, course_id)
        VALUES (?, ?)
        ON DUPLICATE KEY UPDATE course_id = VALUES(course_id)`,
        [req.params.profileId, body.courseId],
      );

      res.json({ course: courses[0] });
    } catch (error) {
      next(error);
    }
  });

  router.delete(
    '/:profileId/courses/:courseId',
    requireCsrf,
    async (req, res, next) => {
      if (!/^[1-9]\d{0,19}$/.test(req.params.courseId)) {
        return res.status(400).json({
          error: 'Invalid course ID.',
        });
      }

      try {
        await pool.execute(
          `DELETE FROM profile_courses
          WHERE profile_id = ? AND course_id = ?`,
          [req.params.profileId, req.params.courseId],
        );

        res.status(204).end();
      } catch (error) {
        next(error);
      }
    },
  );


  router.get('/:profileId/interests', async (req, res, next) => {
    try {
      const [interests] = await pool.execute(
        `SELECT CAST(i.id AS CHAR) AS id, i.slug, i.name, i.kind
         FROM profile_interests pi
         JOIN interests i ON i.id = pi.interest_id
         WHERE pi.profile_id = ?
           AND (? <> 'organizations' OR i.kind IN ('category','activity','topic'))
         ORDER BY i.name, i.id`,
        [req.params.profileId, req.ownedProfileMode],
      );

      res.json({ interests });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/:profileId/interests',
    requireCsrf,
    async (req, res, next) => {
      const body = req.body;

      if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).some((key) => key !== 'interestId') ||
        typeof body.interestId !== 'string' ||
        !/^[1-9]\d{0,19}$/.test(body.interestId)
      ) {
        return res.status(400).json({
          error: 'Provide a valid interest ID.',
        });
      }

      try {
        const [rows] = await pool.execute(
          `SELECT CAST(id AS CHAR) AS id, slug, name, kind
           FROM interests WHERE id = ?`,
          [body.interestId],
        );

        if (!rows.length) {
          return res.status(404).json({
            error: 'Interest not found.',
          });
        }

        if (req.ownedProfileMode === 'organizations' && !['category','activity','topic'].includes(rows[0].kind)) {
          return res.status(400).json({ error: 'Choose a general interest for this profile.' });
        }

        // Adding the same interest twice keeps one saved selection.
        await pool.execute(
          `INSERT INTO profile_interests (profile_id, interest_id)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE interest_id = VALUES(interest_id)`,
          [req.params.profileId, body.interestId],
        );

        res.json({ interest: rows[0] });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    '/:profileId/interests/:interestId',
    requireCsrf,
    async (req, res, next) => {
      if (!/^[1-9]\d{0,19}$/.test(req.params.interestId)) {
        return res.status(400).json({
          error: 'Invalid interest ID.',
        });
      }

      try {
        await pool.execute(
          `DELETE FROM profile_interests
           WHERE profile_id = ? AND interest_id = ?`,
          [req.params.profileId, req.params.interestId],
        );

        res.status(204).end();
      } catch (error) {
        next(error);
      }
    },
  );

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error('Profile request failed:', error.code || error.name);
    res.status(500).json({
      error: 'Unable to complete the profile request. Please try again.',
    });
  });

  return router;
};
