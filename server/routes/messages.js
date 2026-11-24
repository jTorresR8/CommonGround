const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const requireCsrf = require('../middleware/requireCsrf');
const { rateLimit } = require('express-rate-limit');

function validId(value) {
  return (
    typeof value === 'string' &&
    /^[1-9]\d{0,19}$/.test(value) &&
    BigInt(value) <= 18446744073709551615n
  );
}

module.exports = function createMessageRoutes(pool) {
  const router = express.Router();

    const sendLimiter = rateLimit({
        windowMs: 60 * 1000,
        limit: 30,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        keyGenerator: (req) => String(req.session.userId),
        message: {
        error: 'You are sending messages too quickly. Try again shortly.',
        },
    });

  router.use(requireAuth);
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/:matchId/messages', async (req, res, next) => {
    const { matchId } = req.params;
    const after = req.query.after ?? '0';

    if (
      !validId(matchId) ||
      (after !== '0' && !validId(after))
    ) {
      return res.status(400).json({
        error: 'Invalid match or message cursor.',
      });
    }

    try {
      const [matches] = await pool.execute(
        `SELECT
           CAST(m.id AS CHAR) AS matchId,
           CAST(mine.id AS CHAR) AS myProfileId
         FROM profile_matches m
         JOIN profiles mine
           ON mine.id IN (m.profile_low_id, m.profile_high_id)
         JOIN profiles other
           ON other.id = CASE
             WHEN mine.id = m.profile_low_id
               THEN m.profile_high_id
             ELSE m.profile_low_id
           END
         WHERE m.id = ?
           AND mine.user_id = ?
           AND m.ended_at IS NULL
           AND mine.is_active = 1
           AND other.is_active = 1
           AND NOT EXISTS (
             SELECT 1 FROM user_blocks b
             WHERE (b.blocker_user_id = mine.user_id
                    AND b.blocked_user_id = other.user_id)
                OR (b.blocker_user_id = other.user_id
                    AND b.blocked_user_id = mine.user_id)
           )`,
        [matchId, req.session.userId],
      );

      if (!matches.length) {
        return res.status(404).json({
          error: 'Conversation unavailable.',
        });
      }

      const [rows] = await pool.execute(
        `SELECT
           CAST(id AS CHAR) AS id,
           CAST(sender_profile_id AS CHAR) AS senderProfileId,
           client_message_id AS clientMessageId,
           body,
           created_at AS createdAt
         FROM match_messages
         WHERE match_id = ? AND id > ?
         ORDER BY id ASC
         LIMIT 101`,
        [matchId, after],
      );

      const messages = rows.slice(0, 100);

      res.json({
        myProfileId: matches[0].myProfileId,
        messages,
        hasMore: rows.length > 100,
        nextCursor: messages.at(-1)?.id ?? after,
      });
    } catch (error) {
      next(error);
    }
  });

    router.post(
        '/:matchId/messages',
        requireCsrf,
        sendLimiter,
        async (req, res, next) => {
        const { matchId } = req.params;
        const { body, clientMessageId } = req.body ?? {};

        if (
            !validId(matchId) ||
            typeof body !== 'string' ||
            !body.trim() ||
            Array.from(body.trim()).length > 2000 ||
            typeof clientMessageId !== 'string' ||
            !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
            clientMessageId,
            )
        ) {
            return res.status(400).json({
            error: 'Enter a message of 1–2000 characters with a valid message ID.',
            });
        }

        const text = body.trim();
        const messageKey = clientMessageId.toLowerCase();
        let connection;

        try {
            connection = await pool.getConnection();
            await connection.beginTransaction();

            const [matches] = await connection.execute(
            `SELECT
                CAST(mine.id AS CHAR) AS myProfileId,
                CAST(mine.user_id AS CHAR) AS myUserId,
                CAST(other.user_id AS CHAR) AS otherUserId
            FROM profile_matches m
            JOIN profiles mine
                ON mine.id IN (m.profile_low_id, m.profile_high_id)
            JOIN profiles other
                ON other.id = CASE
                WHEN mine.id = m.profile_low_id
                    THEN m.profile_high_id
                ELSE m.profile_low_id
                END
            WHERE m.id = ?
                AND mine.user_id = ?
                AND m.ended_at IS NULL
                AND mine.is_active = 1
                AND other.is_active = 1
                AND NOT EXISTS (
                SELECT 1 FROM user_blocks b
                WHERE (b.blocker_user_id = mine.user_id
                        AND b.blocked_user_id = other.user_id)
                    OR (b.blocker_user_id = other.user_id
                        AND b.blocked_user_id = mine.user_id)
                )
            FOR UPDATE`,
            [matchId, req.session.userId],
            );

            if (!matches.length) {
            await connection.rollback();
            return res.status(404).json({
                error: 'Conversation unavailable.',
            });
            }

            const senderProfileId = matches[0].myProfileId;

            const [existing] = await connection.execute(
            `SELECT
                CAST(id AS CHAR) AS id,
                CAST(match_id AS CHAR) AS matchId,
                CAST(sender_profile_id AS CHAR) AS senderProfileId,
                client_message_id AS clientMessageId,
                body,
                created_at AS createdAt
            FROM match_messages
            WHERE sender_profile_id = ? AND client_message_id = ?
            FOR UPDATE`,
            [senderProfileId, messageKey],
            );

            if (existing.length) {
            const message = existing[0];

            if (message.matchId !== matchId || message.body !== text) {
                await connection.rollback();
                return res.status(409).json({
                error: 'That message ID was already used for another message.',
                });
            }

            await connection.commit();
            return res.json({ message });
            }

            await connection.execute(
            `INSERT INTO match_messages
                (match_id, sender_profile_id, client_message_id, body)
            VALUES (?, ?, ?, ?)`,
            [matchId, senderProfileId, messageKey, text],
            );

            const [messages] = await connection.execute(
            `SELECT
                CAST(id AS CHAR) AS id,
                CAST(match_id AS CHAR) AS matchId,
                CAST(sender_profile_id AS CHAR) AS senderProfileId,
                client_message_id AS clientMessageId,
                body,
                created_at AS createdAt
            FROM match_messages
            WHERE sender_profile_id = ? AND client_message_id = ?`,
            [senderProfileId, messageKey],
            );

        await connection.commit();

        const io = req.app.get('io');

        if (io) {
            io.to(`user:${matches[0].myUserId}`)
            .to(`user:${matches[0].otherUserId}`)
            .emit('messages:changed');

        io.to(`user:${myUserId}`)
          .to(`user:${otherUserId}`)
          .emit('relationships:changed');
        }

        return res.status(201).json({ message: messages[0] });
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

    router.post('/:matchId/unmatch', requireCsrf, async (req, res, next) => {
    const { matchId } = req.params;

    if (!validId(matchId)) {
      return res.status(400).json({ error: 'Invalid match.' });
    }

    let connection;

    try {
      connection = await pool.getConnection();
      await connection.beginTransaction();

      const [matches] = await connection.execute(
        `SELECT
           CAST(mine.user_id AS CHAR) AS myUserId,
           CAST(other.user_id AS CHAR) AS otherUserId
         FROM profile_matches m
         JOIN profiles mine
           ON mine.id IN (m.profile_low_id, m.profile_high_id)
         JOIN profiles other
           ON other.id = CASE
             WHEN mine.id = m.profile_low_id
               THEN m.profile_high_id
             ELSE m.profile_low_id
           END
         WHERE m.id = ? AND mine.user_id = ?
         FOR UPDATE`,
        [matchId, req.session.userId],
      );

      if (!matches.length) {
        await connection.rollback();
        return res.status(404).json({
          error: 'Match unavailable.',
        });
      }

      await connection.execute(
        `UPDATE profile_matches
         SET ended_at = COALESCE(ended_at, UTC_TIMESTAMP(6))
         WHERE id = ?`,
        [matchId],
      );

      await connection.commit();

      const io = req.app.get('io');

      if (io) {
        io.to(`user:${matches[0].myUserId}`)
          .to(`user:${matches[0].otherUserId}`)
          .emit('messages:changed');
      }

      return res.json({ unmatched: true });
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
  });

    router.post('/:matchId/block', requireCsrf, async (req, res, next) => {
        const { matchId } = req.params;

        if (!validId(matchId)) {
        return res.status(400).json({ error: 'Invalid match.' });
        }

        let connection;

        try {
        const [participants] = await pool.execute(
            `SELECT CAST(other.user_id AS CHAR) AS otherUserId
            FROM profile_matches m
            JOIN profiles mine
            ON mine.id IN (m.profile_low_id, m.profile_high_id)
            JOIN profiles other
            ON other.id = CASE
                WHEN mine.id = m.profile_low_id
                THEN m.profile_high_id
                ELSE m.profile_low_id
            END
            WHERE m.id = ? AND mine.user_id = ?`,
            [matchId, req.session.userId],
        );

        if (!participants.length) {
            return res.status(404).json({
            error: 'Match unavailable.',
            });
        }

        const myUserId = String(req.session.userId);
        const otherUserId = participants[0].otherUserId;

        if (myUserId === otherUserId) {
            return res.status(400).json({
            error: 'You cannot block yourself.',
            });
        }

        connection = await pool.getConnection();
        await connection.beginTransaction();

        await connection.execute(
            `SELECT id FROM profiles
            WHERE user_id IN (?, ?)
            ORDER BY id
            FOR UPDATE`,
            [myUserId, otherUserId],
        );

        await connection.execute(
            `INSERT INTO user_blocks (blocker_user_id, blocked_user_id)
            VALUES (?, ?)
            ON DUPLICATE KEY UPDATE
            blocker_user_id = VALUES(blocker_user_id)`,
            [myUserId, otherUserId],
        );

        await connection.execute(
            `UPDATE profile_matches m
            JOIN profiles low_profile
            ON low_profile.id = m.profile_low_id
            JOIN profiles high_profile
            ON high_profile.id = m.profile_high_id
            SET m.ended_at = COALESCE(m.ended_at, UTC_TIMESTAMP(6))
            WHERE (low_profile.user_id = ? AND high_profile.user_id = ?)
                OR (low_profile.user_id = ? AND high_profile.user_id = ?)`,
            [myUserId, otherUserId, otherUserId, myUserId],
        );

        await connection.commit();

        const io = req.app.get('io');

        if (io) {
            io.to(`user:${myUserId}`)
            .to(`user:${otherUserId}`)
            .emit('messages:changed');
        }

        return res.json({ blocked: true });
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
    });

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);

    console.error('Messaging request failed:', error.code ?? error.name);

    res.status(500).json({
      error: 'Unable to complete the messaging request.',
    });
  });

  return router;
};