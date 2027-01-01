# The Rooms backup

Every Sunday `Back up Rooms` (`.github/workflows/backup-rooms.yml`) copies the Cloudflare database `rdc-enquiries`
(rooms, client notes, approvals, paid marks; also enquiries and subscribers) and the bucket `rdc-rooms` (sketches, finals,
mood board copies), locks the copy with your password, and keeps it 90 days. The repository is public, so the password is
what keeps it private.

## Set it up once

1. Make a long password (20 characters or more) and save it in your password manager. **Without it the copies cannot be
   opened, and nobody can reset it.**
2. GitHub, `tegix62/rdc`: Settings, Secrets and variables, Actions, "New repository secret". Name `BACKUP_PASSPHRASE`.
3. Cloudflare dashboard: My Profile, API Tokens, edit the token GitHub uses. Add the permissions `Account, D1, Edit`
   (exporting needs it) and `Account, Workers R2 Storage, Read`. Save. The token itself stays the same.
4. GitHub: Actions, "Back up Rooms", "Run workflow". It should end green, with a file under "Artifacts".

## Restore

1. GitHub: Actions, "Back up Rooms", open a run, download the artifact and unzip it.
2. In a terminal, in that folder (macOS: `brew install gnupg` once). It asks for the password:

   ```
   gpg -o rooms.tar.gz -d rooms-backup.tar.gz.gpg
   tar -xzf rooms.tar.gz
   ```

   You now have `rooms/database.sql` and `rooms/files/`, readable on your computer.
3. **Files**, from the repository's folder (signed in with `npx wrangler@3 login`):

   ```
   node scripts/backup-rooms.mjs restore path/to/rooms
   ```

   This writes each file back into `rdc-rooms` under its old name, over any file of that name.
4. **Database**, into a new empty one, so nothing current is lost:

   ```
   npx wrangler@3 d1 create rdc-restored
   npx wrangler@3 d1 execute rdc-restored --remote --file=path/to/rooms/database.sql
   ```

   Then Cloudflare: the Pages project, Settings, Bindings, change `DB` to `rdc-restored`, and deploy to production.

If something was only just deleted from the database, Cloudflare can also turn it back in time, with no copy needed:
`npx wrangler@3 d1 time-travel restore rdc-enquiries --timestamp=2027-01-01T12:00:00Z` (7 to 30 days back, by plan).
