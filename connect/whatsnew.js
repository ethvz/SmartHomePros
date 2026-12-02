/* What's New (Settings > What's new on the SHP page, and in each app's settings).
   Only new features and bigger changes, newest first; small fixes and polish stay out.
   Each entry: d (date, YYYY-MM-DD), t (title, a few words), s (one short line), go (where a tap takes you):
     'pitch:<page>[/<tab>]'  Fast Pitch page (and its tab), e.g. 'pitch:dbcp/cmp'; 'pitch:3d' = the 3D Home
     'recruit:<section>'     Fast Recruit section (its #hash), e.g. 'recruit:recruiting-home'
     'shp:<place>'           SHP page: social, ann (announcements), newann, account, admin, cal, links, calls, settings
   lv (optional): lowest role that sees it (1 manager, 2 admin, 3 owner). */
window.SHP_WN = [
  { d: '2026-12-02', t: 'Settings on every device', s: 'Your look, start screen, layout and side bar follow you to every device you sign in on. The Dashboard starts in dark mode, or match your system. Apps download themselves in the Home Screen app.', go: 'shp:settings' },
  { d: '2026-12-02', t: 'Feedback in the app', s: 'Send ideas or problems from any menu. Crashes report themselves with the device and screen, and admins see everything in Settings > Feedback.', go: 'shp:sendfb' },
  { d: '2026-12-02', t: 'Managers post announcements', s: 'Managers can post announcements to their own division from the + in All announcements.', go: 'shp:newann' },
  { d: '2026-12-02', t: 'Who is on right now', s: 'Admin shows how many people are using the app right now. Tap the number to see who.', go: 'shp:admin' },
  { d: '2026-12-02', t: 'Smoother page changes', s: 'Pages in Fast Pitch and Fast Recruit glide in fully drawn, with no flashes or jumps, and apps open in one smooth motion.', go: 'pitch:home' },
  { d: '2026-12-02', t: 'Automatic offline downloads', s: 'Fast Pitch and Fast Recruit save to your device in the background and stay up to date, no pop-up. Turn it off in Settings.', go: 'shp:settings' },
  { d: '2026-12-02', t: 'New menus', s: 'The Dashboard, Fast Pitch and Fast Recruit menus share one look: switch apps at the top, your current page is marked, and they open from the menu button.', go: 'pitch:home' },
  { d: '2026-12-02', t: '3D Home from any product', s: 'Every Fast Pitch product page has the Tiles | 3D Home switch: pick 3D Home to see that product in the house.', go: 'pitch:dbcp' },
  { d: '2026-12-02', t: 'Springy carousels', s: 'Guests and Incentive trips swipe smoothly and always land on a card; tap a side card to bring it forward.', go: 'recruit:guests' },
  { d: '2026-12-02', t: 'Brighter photos', s: 'Lighter fades across Fast Pitch and Fast Recruit, so the photos fill the screen. Sales rules is now a round button under the star.', go: 'recruit:why-vivint' },
  { d: '2026-12-02', t: 'Usage insights', s: 'Admin > Insights shows time in each app, top sections, Custom flow favorites, devices and peak hours; People shows each person’s time today, this week and all time.', go: 'shp:admin', lv: 1 },
  { d: '2026-12-02', t: 'Realistic 3D Home', s: 'Lights glow, windows and car paint reflect the night sky, and furniture casts soft contact shadows.', go: 'pitch:3d' },
  { d: '2026-12-01', t: 'Swipe between products', s: 'On any Fast Pitch product page, swipe in from the left or right edge for the previous or next product.', go: 'pitch:dbcp' },
  { d: '2026-12-01', t: 'Light mode', s: 'The Dashboard follows your iPhone or iPad\'s light or dark setting; pick one in Settings > Appearance.', go: 'shp:settings' },
  { d: '2026-12-01', t: 'Event times', s: 'Calendar events can have a start and end time, shown in Month, Week, Day and Coming up.', go: 'shp:cal' },
  { d: '2026-12-01', t: 'Video library', s: 'Every Fast Pitch and Fast Recruit video in one place, filtered by app. Open it from the Dashboard menu.', go: 'shp:videos' },
  { d: '2026-12-01', t: 'Full pages', s: 'Calendar, Contacts and Quick links each open as a full page from the Dashboard menu or their widget.', go: 'shp:cal' },
  { d: '2026-12-01', t: 'Search or ask', s: 'Search every page of the app from the Dashboard, or ask a question and get the answer from inside the app.', go: 'shp:search' },
  { d: '2026-12-01', t: 'Manage announcements', s: 'Hold an announcement in All announcements: hide it to the Archive or remove it. The + tile adds a new one. Every event and announcement can be edited.', go: 'shp:ann', lv: 2 },
  { d: '2026-12-01', t: 'Announcements up top', s: 'The Dashboard opens on the five newest announcements: swipe through them, tap one for full screen, then Share it.', go: 'shp:ann' },
  { d: '2026-12-01', t: 'Dated announcements', s: 'Add a date or date range to a new announcement and it goes on the calendar too.', go: 'shp:newann', lv: 2 },
  { d: '2026-12-01', t: 'One Settings button on iPhone', s: 'Tap your photo for Settings; your name at the top opens your account. Fast Pitch\'s Tiles | 3D Home switch moved to the top corner.', go: 'shp:settings' },
  { d: '2026-12-01', t: 'Made for iPhone sideways', s: 'Every app fills a sideways iPhone: bigger text and pictures, menus that float, lighter fades.', go: 'recruit:why-vivint' },
  { d: '2026-12-01', t: 'Pinch out to the Dashboard', s: 'On the Fast Pitch or Fast Recruit home screen, pinch in with two fingers to go back to the Dashboard.', go: 'pitch:home' },
  { d: '2026-11-30', t: 'New side bar on iPad', s: 'Menu, Dashboard and back on top, your apps in your order (hold one and drag), your photo opens Settings.', go: 'pitch:home' },
  { d: '2026-11-30', t: 'Badge ID on your account', s: 'New accounts add their Vivint badge ID when they sign up. Admins see it on each person.', go: 'shp:account' },
  { d: '2026-11-30', t: 'Edit and remove announcements', s: 'New announcements show in the header circles. Admins: open one to edit or remove it.', go: 'shp:ann', lv: 2 },
  { d: '2026-11-30', t: 'New comparison layout', s: 'Doorbell and Outdoor Camera: Why We Win list on the left, Vivint footage above the competitor on the right.', go: 'pitch:ocp/cmp' },
  { d: '2026-11-30', t: 'Hub and keypad light bars', s: 'In the 3D Home the LED bar under the Smart Hub and Keypad glows and lights the wall in the arm colour.', go: 'pitch:3d' },
  { d: '2026-11-30', t: 'Outdoor camera comparisons', s: 'Side-by-side footage against Arlo, Ring, Nest, Blink, Eufy, SimpliSafe and Wyze. Tap a Why We Win point for the proof.', go: 'pitch:ocp/cmp' },
  { d: '2026-11-30', t: 'Calendar events', s: 'Admins: tap + on the calendar to add an event for everyone or chosen divisions, or remove one.', go: 'shp:cal', lv: 2 },
  { d: '2026-11-30', t: 'Custom Flow on every device', s: 'Your starred Fast Recruit sections and their order follow your account.', go: 'recruit:recruiting-home' },
  { d: '2026-11-30', t: 'Screen previews in the menu', s: 'The Fast Recruit menu shows each screen again. Hide the previews from the menu header.', go: 'recruit:recruiting-home' },
  { d: '2026-11-30', t: 'Edit the social library', s: 'Admins: hold a post to edit. Tap the x to remove it, drag to reorder. Everyone sees the change.', go: 'shp:social', lv: 2 },
  { d: '2026-11-30', t: 'Fast Recruit story posts', s: '12 ready-to-post recruiting stories, video and photo, back in the Recruiting library.', go: 'shp:social' },
  { d: '2026-11-30', t: 'Doorbell comparison videos', s: 'Real side-by-side footage against Ring, Nest, Arlo, Eufy, SimpliSafe and Wyze. Tap a Why We Win point for the proof.', go: 'pitch:dbcp/cmp' },
  { d: '2026-11-30', t: 'Social media library', s: 'Ready-to-post photos for recruiting and for selling, in every menu. Share, save or copy the caption.', go: 'shp:social' },
  { d: '2026-11-30', t: 'Post announcements', s: 'Admins can post with photos and files from the + beside All announcements.', go: 'shp:newann', lv: 2 },
  { d: '2026-11-30', t: 'Fast Recruit Custom Flow', s: 'Star the sections you want and present only those, in your order. Switch with the arrows button.', go: 'recruit:recruiting-home' },
  { d: '2026-11-30', t: 'Side bar on iPad', s: 'Switch apps, go back, open settings and the menu from the bar on the left. Hide it for full screen.', go: 'pitch:home' },
  { d: '2026-11-30', t: 'Account settings', s: 'Add your photo, change your email or password.', go: 'shp:account' },
  { d: '2026-11-30', t: 'Admin page', s: 'Everyone on the team with photos, last sign-on and app usage.', go: 'shp:admin', lv: 1 },
  { d: '2026-11-26', t: '3D Home live demo', s: 'Walk the house room to room and run the whole system: alarm, cameras, locks and lights together.', go: 'pitch:3d' },
  { d: '2026-11-25', t: 'Season calendar', s: 'Every event of the season. Add it to your own calendar in one tap.', go: 'shp:cal' },
  { d: '2026-11-25', t: 'Imagine commercial', s: 'The new Vivint commercial, full screen with sound, in the video library.', go: 'pitch:videos' }
];
