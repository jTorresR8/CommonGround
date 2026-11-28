const { getPhotoPath, deletePhoto } = require('../services/profile-photo-storage');
const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const requireCsrf = require('../middleware/requireCsrf');
const { organizations } = require('../../data/uf-organizations.json');
const interestMap = require('../../data/organization-interest-map.json');

const interestsByOrganization = new Map(
  interestMap.map((entry) => [entry.organization_id, entry.matched_interest_slugs])
);

module.exports = function createClubRoutes(pool) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/discovery', async (req, res) => {
    const [clubs] = await pool.execute(
      `SELECT CAST(c.id AS CHAR) AS id, c.name, c.description,
              (SELECT CAST(cp.id AS CHAR) FROM club_photos cp WHERE cp.club_id = c.id
               ORDER BY cp.position LIMIT 1) AS coverId,
              (SELECT COUNT(*) FROM club_interests ci JOIN profile_interests pi
               ON pi.interest_id = ci.interest_id AND pi.profile_id = p.id
               WHERE ci.club_id = c.id) AS sharedCount
       FROM profiles p JOIN clubs c ON c.manager_user_id <> p.user_id
       WHERE p.user_id = ? AND p.mode = 'organizations' AND p.is_active = 1
         AND NOT EXISTS (SELECT 1 FROM club_memberships m
                         WHERE m.club_id = c.id AND m.profile_id = p.id)
       ORDER BY sharedCount DESC, c.name, c.id`,
      [req.session.userId]
    );
    res.json({ clubs });
  });

  router.get('/images/:photoId', async (req, res, next) => {
    if (!/^[1-9]\d{0,19}$/.test(req.params.photoId)) return res.sendStatus(404);
    const [rows] = await pool.execute('SELECT storage_key FROM club_photos WHERE id = ?', [req.params.photoId]);
    if (!rows.length) return res.sendStatus(404);
    res.set('Cache-Control', 'private, no-store');
    res.sendFile(getPhotoPath(rows[0].storage_key), err => { if (err) next(err); });
  });

  router.get('/directory', (req, res) => {
    const query = req.query.q;
    if (typeof query !== 'string' || query.trim().length < 2) {
      return res.json({ organizations: [] });
    }

    const search = query.trim().toLowerCase();
    const results = organizations
      .filter((org) => org.name.toLowerCase().includes(search))
      .slice(0, 15)
      .map((org) => ({
        directoryOrganizationId: org.id,
        name: org.name.trim(),
        description: org.description?.trim() || org.summary?.trim() || '',
        suggestedInterestSlugs: interestsByOrganization.get(org.id) || [],
      }));

    return res.json({ organizations: results });
  });

    router.get('/managed', async (req, res, next) => {
        try {
        const [clubs] = await pool.execute(
            `SELECT CAST(id AS CHAR) AS id,
                    name,
                    directory_organization_id AS directoryOrganizationId
            FROM clubs
            WHERE manager_user_id = ?
            ORDER BY name, id`,
            [req.session.userId]
        );

        return res.json({ clubs });
        } catch (error) {
        return next(error);
        }
    });

      router.post('/', requireCsrf, async (req, res) => {
        const directoryId = req.body?.directoryOrganizationId;
        const org = organizations.find((entry) => entry.id === directoryId);

        if (!org) {
        return res.status(400).json({ error: 'Choose a club from the UF directory.' });
        }

        const name = org.name.trim();
        if (name.length > 100) {
        return res.status(422).json({ error: 'This club name exceeds the 100-character limit.' });
        }

        const description = org.description?.trim() || org.summary?.trim() || '';
        const slugs = [...new Set(interestsByOrganization.get(org.id) || [])];
        const connection = await pool.getConnection();

        try {
        await connection.beginTransaction();

        const [club] = await connection.execute(
            `INSERT INTO clubs (manager_user_id, directory_organization_id, name, description)
            VALUES (?, ?, ?, ?)`,
            [req.session.userId, org.id, name, description]
        );

        if (slugs.length > 0) {
            const placeholders = slugs.map(() => '?').join(', ');
            const [tags] = await connection.execute(
            `INSERT INTO club_interests (club_id, interest_id)
            SELECT ?, id FROM interests WHERE kind IN ('category', 'activity', 'topic') AND slug IN (${placeholders})`,
            [club.insertId, ...slugs]
            );

            if (tags.affectedRows !== slugs.length) {
            await connection.rollback();
            return res.status(422).json({
                error: 'Some suggested interests are missing from the local catalog.',
            });
            }
        }

        await connection.commit();
        return res.status(201).json({
            club: { id: String(club.insertId), name, directoryOrganizationId: org.id },
        });
        } catch (error) {
        await connection.rollback();

        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'This club already has a board.' });
        }

        throw error;
        } finally {
        connection.release();
        }
    });

        router.get('/joined', async (req, res, next) => {
            try {
            const [clubs] = await pool.execute(
                `SELECT CAST(c.id AS CHAR) AS id,
                        c.name,
                        m.joined_at AS joinedAt
                FROM club_memberships m
                JOIN clubs c ON c.id = m.club_id
                JOIN profiles p ON p.id = m.profile_id
                WHERE p.user_id = ? AND p.mode = 'organizations'
                ORDER BY m.joined_at DESC, c.id`,
                [req.session.userId]
            );

            return res.json({ clubs });
            } catch (error) {
            return next(error);
            }
        });

      router.get('/:clubId', async (req, res) => {
        const { clubId } = req.params;

        if (!/^[1-9]\d{0,19}$/.test(clubId)) {
        return res.status(400).json({ error: 'Invalid club ID.' });
        }

        const [clubs] = await pool.execute(
        `SELECT CAST(id AS CHAR) AS id, name, description,
                meeting_details AS meetingDetails,
                contact_email AS contactEmail,
                announcement,
                (manager_user_id = ?) AS canManage
        FROM clubs
        WHERE id = ?`,
        [req.session.userId, clubId]
        );

        if (clubs.length === 0) {
        return res.status(404).json({ error: 'Club not found.' });
        }

        const [interests] = await pool.execute(
        `SELECT CAST(i.id AS CHAR) AS id, i.slug, i.name, i.kind,
               EXISTS (SELECT 1 FROM profile_interests pi JOIN profiles p ON p.id = pi.profile_id
                       WHERE pi.interest_id = i.id AND p.user_id = ? AND p.mode = 'organizations'
                         AND p.is_active = 1) AS isShared
        FROM club_interests ci
        JOIN interests i ON i.id = ci.interest_id
        WHERE ci.club_id = ?
        ORDER BY isShared DESC, i.name`,
        [req.session.userId, clubId]
        );

        const [photos] = await pool.execute(
          'SELECT CAST(id AS CHAR) AS id, position FROM club_photos WHERE club_id = ? ORDER BY position',
          [clubId]
        );
        return res.json({
            club: {
                ...clubs[0],
                photos: photos.map(photo => ({ ...photo, url: `/api/clubs/images/${photo.id}` })),
                canManage: Boolean(clubs[0].canManage),
                interests,
            },
            });
    });

      router.post('/:clubId/interests', requireCsrf, async (req, res, next) => {
        const { clubId } = req.params;
        const interestId = req.body?.interestId;
        const validId = /^[1-9]\d{0,19}$/;

        if (!validId.test(clubId) || typeof interestId !== 'string' || !validId.test(interestId)) {
        return res.status(400).json({ error: 'Choose a valid club and interest.' });
        }

        try {
        const [result] = await pool.execute(
            `INSERT INTO club_interests (club_id, interest_id)
            SELECT c.id, i.id
            FROM clubs c
            JOIN interests i ON i.id = ? AND i.kind IN ('category', 'activity', 'topic')
            WHERE c.id = ? AND c.manager_user_id = ?`,
            [interestId, clubId, req.session.userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Managed club or interest not found.' });
        }

        return res.status(201).json({ interestId });
        } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(200).json({ interestId });
        }
        return next(error);
        }
    });

    router.delete('/:clubId/interests/:interestId', requireCsrf, async (req, res, next) => {
        const { clubId, interestId } = req.params;
        const validId = /^[1-9]\d{0,19}$/;

        if (!validId.test(clubId) || !validId.test(interestId)) {
        return res.status(400).json({ error: 'Choose a valid club and interest.' });
        }

        try {
        const [result] = await pool.execute(
            `DELETE ci
            FROM club_interests ci
            JOIN clubs c ON c.id = ci.club_id
            WHERE ci.club_id = ? AND ci.interest_id = ? AND c.manager_user_id = ?`,
            [clubId, interestId, req.session.userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Saved interest not found for this managed club.' });
        }

        return res.sendStatus(204);
        } catch (error) {
        return next(error);
        }
    });

      router.patch('/:clubId/details', requireCsrf, async (req, res, next) => {
        const { clubId } = req.params;
        const { name, description, announcement } = req.body ?? {};

        if (!/^[1-9]\d{0,19}$/.test(clubId)) {
        return res.status(400).json({ error: 'Invalid club ID.' });
        }

        if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
        return res.status(400).json({
            error: 'Enter a club name between 1 and 100 characters.',
        });
        }

        if (typeof description !== 'string' || Buffer.byteLength(description.trim(), 'utf8') > 65535) {
        return res.status(400).json({ error: 'Enter a valid club bio that fits the text field.' });
        }

        if (typeof announcement !== 'string' || announcement.trim().length > 2000) {
        return res.status(400).json({
            error: 'Enter an announcement of up to 2,000 characters.',
        });
        }

        const details = {
        name: name.trim(),
        description: description.trim(),
        announcement: announcement.trim() || null,
        };

        try {
        const [result] = await pool.execute(
            `UPDATE clubs
            SET name = ?, description = ?, announcement = ?
            WHERE id = ? AND manager_user_id = ?`,
            [details.name, details.description, details.announcement, clubId, req.session.userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'No managed club found with that ID.' });
        }

        return res.json({ club: details });
        } catch (error) {
        return next(error);
        }
    });

      router.patch('/:clubId/announcement', requireCsrf, async (req, res) => {
        const { clubId } = req.params;
        const announcement = req.body?.announcement;

        if (!/^[1-9]\d{0,19}$/.test(clubId)) {
        return res.status(400).json({ error: 'Invalid club ID.' });
        }

        if (typeof announcement !== 'string' || announcement.trim().length > 2000) {
        return res.status(400).json({
            error: 'Enter an announcement of up to 2,000 characters.',
        });
        }

        const text = announcement.trim() || null;
        const [result] = await pool.execute(
        `UPDATE clubs
        SET announcement = ?
        WHERE id = ? AND manager_user_id = ?`,
        [text, clubId, req.session.userId]
        );

        if (result.affectedRows === 0) {
        return res.status(404).json({ error: 'No managed club found with that ID.' });
        }

        return res.json({ announcement: text });
    });

      router.post('/:clubId/join', requireCsrf, async (req, res, next) => {
        const { clubId } = req.params;

        if (!/^[1-9]\d{0,19}$/.test(clubId)) {
        return res.status(400).json({ error: 'Invalid club ID.' });
        }

        try {
        const [result] = await pool.execute(
            `INSERT INTO club_memberships (club_id, profile_id)
            SELECT c.id, p.id
            FROM clubs c
            JOIN profiles p ON p.user_id = ?
            AND p.mode = 'organizations'
            AND p.is_active = 1
            WHERE c.id = ?`,
            [req.session.userId, clubId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
            error: 'Club unavailable or no active Organizations profile.',
            });
        }

        return res.status(201).json({ clubId, joined: true });
        } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(200).json({ clubId, joined: true });
        }

        return next(error);
        }
    });


  router.delete('/:clubId', requireCsrf, async (req, res, next) => {
    const { clubId } = req.params;
    if (!/^[1-9]\d{0,19}$/.test(clubId)) return res.sendStatus(404);
    const connection = await pool.getConnection();
    let photos;
    try {
      await connection.beginTransaction();
      const [clubs] = await connection.execute(
        'SELECT id FROM clubs WHERE id = ? AND manager_user_id = ? FOR UPDATE',
        [clubId, req.session.userId]
      );
      if (!clubs.length) {
        await connection.rollback();
        return res.sendStatus(404);
      }
      [photos] = await connection.execute('SELECT storage_key FROM club_photos WHERE club_id = ?', [clubId]);
      await connection.execute('DELETE FROM club_photos WHERE club_id = ?', [clubId]);
      await connection.execute('DELETE FROM clubs WHERE id = ?', [clubId]);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
    for (const photo of photos) {
      try {
        await deletePhoto(photo.storage_key);
      } catch (error) {
        console.error('Could not remove deleted club photo', error);
      }
    }
    return res.sendStatus(204);
  });

  return router;
};