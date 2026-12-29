# Dashboard acceptance checklist

The port is done only when every line here passes. Check each one in SmartHome Pros (the SPCS service), at the three sizes (iPad landscape 1180×820,
iPad portrait 820×1180, iPhone 390×844), and compare against the screenshots in `reference/`. Report each line as
pass or fail, with a screenshot for every fail.

## A. Nothing changed on the way in (Phase 1)
- [ ] Every file under `app/` has the SHA-256 listed in `MANIFEST.json`. The one exception is `app/shp-backend.js`,
  which is new. Run the check script in COCO_PROMPT.md and paste its output.
- [ ] The SPCS service serves `app/index.html` with its folders exactly as laid out: `connect/`, `nav/`, `pitch/assets/`, `recruit/`.
- [ ] The browser console shows no errors on load, and the network tab shows no 404s.
- [ ] The text is in Vivint Sans, not a system font (check the "g" and "y" against `reference/`).
- [ ] At each of the three sizes it matches `reference/`: side bar, tiles, widgets, stories, background photo.
- [ ] Long-pressing text selects nothing; dragging an image does nothing; pinch does not zoom the browser.
- [ ] Double-tap on empty space zooms 2× and a Zoom out pill appears; tapping it zooms back.
- [ ] Notifications, Settings, Contacts and Calendar each open and close. Inside them, the iframe panels load:
  no blank panel, and no "refused to connect".
- [ ] A setting changed in Settings (for example Dashboard look: Light) is still set after a reload.

## B. Signed in as the SmartHome Pros user (Phase 2)
- [ ] Opening the Dashboard shows no sign-in or sign-up screen.
- [ ] Your name, role and photo appear. Account settings has Name, Phone, Badge ID and photo, but no Email, no Password
  and no Sign out.
- [ ] A brand-new SmartHome Pros user gets a `profiles` row on their first visit, with their division and role from Vivint's
  records: a sales rep is `rep`, and someone with a manager title in `role_map` is `manager` in their division.
- [ ] Change a test person's title or division in the source data (or use a test row): after a reload of the Dashboard,
  their role and division follow.
- [ ] An owner makes someone Admin in the app: they stay Admin after the next refresh from Vivint's records.
- [ ] Changing your name and photo saves, and they are still there on another device.
- [ ] As a rep, calling `SHPBackend.update(<someone else's id>, { name: 'x' })` from the console is refused.
- [ ] As a rep, `SHPBackend.update(<your id>, { role: 'owner' })` leaves your role as rep.
- [ ] As an owner: change someone's role and apps in Admin; the change shows for them after a reload.
- [ ] The founding owner's "View the app as" switches to Rep, Manager and Admin views and back.

## C. Each data area (Phase 3, one line per area as it is connected)
- [ ] **Announcements.**
  - [ ] A manager posts to their division: reps in that division see it; reps in another division do not.
  - [ ] An admin edits and removes it.
  - [ ] A photo attachment shows for readers.
- [ ] **Calendar.**
  - [ ] An admin adds an event for one division only: only that division sees it.
  - [ ] An admin hides a built-in event, and it disappears for everyone.
- [ ] **Social media library.**
  - [ ] An admin adds a post and reorders the library; everyone sees the new order.
  - [ ] Share, Save and Copy caption show up in the library's share stats for a manager.
- [ ] **Usage and insights.**
  - [ ] After 2 minutes of use, Admin > Insights shows time today for you.
  - [ ] People rows show "last active".
  - [ ] Sending the same `track` batch twice counts once.
- [ ] **Settings sync.** Settings changed on one device appear on another after a reload (`prefGet`/`prefSet`, key
  `settings`).
- [ ] **Feedback.**
  - [ ] Sending feedback from the menu creates a `feedback` row stamped with your name and division.
  - [ ] An admin sees it in Settings > Feedback.
- [ ] **Forum.** (Only when porting the Dev Branch; the live app has no Forum since Dec 29 2026.)
  - [ ] Post, comment, reply (a reply to a reply hangs under the same comment), vote up and down. Score and comment
    counts are right after a reload.
  - [ ] A rep deletes their own post but cannot delete someone else's; a manager cannot either; an admin can.
  - [ ] Report a post: a manager sees it in Admin > Reports and dismisses it.
  - [ ] Deleting a reported post marks its report removed.
  - [ ] Tapping a score shows the voters to an admin only.
  - [ ] Notifications > Forum lists replies, comments and upvotes on your posts (upvoter named for admins only).

## D. Regressions to watch for (these broke last time)
- [ ] No file under `app/` was reformatted, minified, renamed, moved, "cleaned up", converted to modules, or re-written in
  React or Streamlit.
- [ ] No inline `<script>` or `<style>` was removed or moved out of `index.html`. A Content-Security-Policy must allow
  them, or the page breaks.
- [ ] No `localStorage` key was renamed.
- [ ] No error message mentions Supabase, `supabase.sql`, SQL, or a stack trace.
