-- Smart Home Pros Dashboard: tables for Pulse (Snowflake). A DRAFT for Coco to adapt to Pulse's database, schema, warehouse
-- and role names. Column names and meanings must stay exactly as written: the page reads them by these names.
-- Who may read or change what is in DATA_CONTRACT.md. Enforce it in the stored procedures or API behind shp-backend.js
-- (or with row access policies); never only in the page.
-- Hybrid tables suit this (many small reads and writes, primary keys enforced). If Pulse uses standard tables, keep the same
-- columns and enforce the keys in the procedures.
-- Ids: profiles.id is the person's stable id in Pulse (a UUID string is fine). Other ids are numbers from a sequence.
-- JSON columns are VARIANT holding real arrays/objects. Times are TIMESTAMP_TZ, shown to the page as ISO 8601 UTC strings.

CREATE SEQUENCE IF NOT EXISTS shp_ids;

CREATE HYBRID TABLE IF NOT EXISTS profiles (
  id          VARCHAR(64) PRIMARY KEY,                  -- stable person id from Pulse's Okta sign-in
  email       VARCHAR(320) NOT NULL DEFAULT '',         -- Vivint email from Okta, lower case (matches existing accounts)
  name        VARCHAR(60)  NOT NULL DEFAULT '',
  phone       VARCHAR(20)  NOT NULL DEFAULT '',
  badge       VARCHAR(20)  NOT NULL DEFAULT '',         -- Vivint badge ID
  division    VARCHAR(20)  NOT NULL DEFAULT 'corporate',-- evolution | puma | coalition | triumph | corporate
  role        VARCHAR(10)  NOT NULL DEFAULT 'rep',      -- the effective role the page sees: role_override, else from role_map
  role_override VARCHAR(10),                            -- admin | owner (or any role) given in the app by an owner; null = Vivint's
  promoted    BOOLEAN      NOT NULL DEFAULT FALSE,      -- made owner by another owner (false on the founding owner)
  apps        VARIANT,                                  -- {"pitch":true,"recruit":true,"pulse":true,"book":true}
  disabled    BOOLEAN      NOT NULL DEFAULT FALSE,
  watch       VARIANT,                                  -- [profile id, ...]
  avatar      VARCHAR(160000) NOT NULL DEFAULT '',      -- data:image/jpeg;base64,... (under 150 KB)
  created_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  last_seen   TIMESTAMP_TZ,
  reports_to  VARCHAR(64)                               -- profile id of this person's direct leader, from Vivint's org chart (supervisor); null = none
);

-- Vivint job title (or job code) -> this app's role. Drafted by Coco from the titles in Pulse, confirmed by Ethan.
-- Titles not listed count as 'rep'. Admin and owner are never given by title (only by an owner, in role_override).
CREATE HYBRID TABLE IF NOT EXISTS role_map (
  vivint_title VARCHAR(200) PRIMARY KEY,
  role         VARCHAR(10) NOT NULL                     -- rep | manager | director | srmanager | regional | srregional | partner
);

CREATE HYBRID TABLE IF NOT EXISTS announcements (
  id          NUMBER PRIMARY KEY DEFAULT shp_ids.NEXTVAL,
  author      VARCHAR(64)  NOT NULL,
  aud         VARCHAR(10)  NOT NULL,                    -- all | division
  division    VARCHAR(20),
  title       VARCHAR(120) NOT NULL,
  body        VARCHAR(2000) NOT NULL,
  urgent      BOOLEAN      NOT NULL DEFAULT FALSE,
  files       VARIANT,                                  -- [{ n, u, ty, sz }]
  created_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP()
);

CREATE HYBRID TABLE IF NOT EXISTS cal_events (
  id          NUMBER PRIMARY KEY DEFAULT shp_ids.NEXTVAL,
  author      VARCHAR(64)  NOT NULL,
  title       VARCHAR(120) NOT NULL DEFAULT '',
  kind        VARCHAR(20)  NOT NULL DEFAULT 'event',
  s           DATE, e DATE,
  st          VARCHAR(5), et VARCHAR(5),                -- 'HH:MM' or null
  divs        VARIANT,                                  -- [] = everyone, else division ids
  ann         NUMBER,                                   -- the announcement this date came with, or null
  hides       VARCHAR(200),                             -- set: this row hides a built-in event (its key)
  created_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP()
);

CREATE HYBRID TABLE IF NOT EXISTS social_posts (
  id          NUMBER PRIMARY KEY DEFAULT shp_ids.NEXTVAL,
  author      VARCHAR(64)  NOT NULL,
  lib         VARCHAR(10)  NOT NULL,                    -- recruit | sell
  caption     VARCHAR(2000) NOT NULL DEFAULT '',
  files       VARIANT,
  created_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP()
);

CREATE HYBRID TABLE IF NOT EXISTS social_layout (
  lib         VARCHAR(10) PRIMARY KEY,
  hide        VARIANT, ord VARIANT,
  updated_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP()
);

CREATE HYBRID TABLE IF NOT EXISTS social_shares (
  id          NUMBER PRIMARY KEY DEFAULT shp_ids.NEXTVAL,
  user_id     VARCHAR(64)  NOT NULL,
  lib         VARCHAR(20)  NOT NULL DEFAULT '',
  k           VARCHAR(300) NOT NULL,
  th          VARCHAR(500) NOT NULL DEFAULT '',
  cap         VARCHAR(140) NOT NULL DEFAULT '',
  act         VARCHAR(5)   NOT NULL,                    -- share | save | copy
  at          TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP()
);

CREATE HYBRID TABLE IF NOT EXISTS usage (
  id          NUMBER PRIMARY KEY DEFAULT shp_ids.NEXTVAL,
  user_id     VARCHAR(64) NOT NULL,
  a           VARCHAR(40) NOT NULL,
  t           TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP()
);

CREATE HYBRID TABLE IF NOT EXISTS usage_daily (
  user_id     VARCHAR(64) NOT NULL,
  day         DATE        NOT NULL,
  app         VARCHAR(10) NOT NULL,                     -- home | pitch | recruit
  kind        VARCHAR(10) NOT NULL,                     -- time sec flow sess open hour tap err scr ver crash cscr cver
  k           VARCHAR(80) NOT NULL DEFAULT '',
  ms          NUMBER      NOT NULL DEFAULT 0,
  n           NUMBER      NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, app, kind, k)
);

CREATE HYBRID TABLE IF NOT EXISTS usage_batches (
  user_id     VARCHAR(64) NOT NULL,
  id          VARCHAR(40) NOT NULL,
  at          TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  PRIMARY KEY (user_id, id)
);

CREATE HYBRID TABLE IF NOT EXISTS user_prefs (
  user_id     VARCHAR(64) NOT NULL,
  k           VARCHAR(40) NOT NULL,
  v           VARIANT,
  updated_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  PRIMARY KEY (user_id, k)
);

-- personal contacts: each rep's own customers / prospects / recruits (DATA_CONTRACT.md section 7). Only the owner reads or writes a row.
CREATE HYBRID TABLE IF NOT EXISTS personal_contacts (
  id          VARCHAR(36)  NOT NULL PRIMARY KEY,          -- UUID made on the device
  owner       VARCHAR(64)  NOT NULL,                      -- the current user, set by the server
  kind        VARCHAR(10)  NOT NULL,                      -- customer | prospect | recruit
  name        VARCHAR(120) NOT NULL DEFAULT '',
  phone       VARCHAR(40)  NOT NULL DEFAULT '',
  email       VARCHAR(200) NOT NULL DEFAULT '',
  address     VARCHAR(300) NOT NULL DEFAULT '',
  notes       VARCHAR(4000) NOT NULL DEFAULT '',
  source      VARCHAR(10)  NOT NULL DEFAULT 'manual',     -- manual | import | sale
  ext_id      VARCHAR(80),                                -- the Vivint account id, for source = 'sale'
  deleted     BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  updated_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(), -- the device's edit time (newer wins)
  synced_at   TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(), -- the server's time of the last write (pcPull reads by it)
  INDEX personal_contacts_owner (owner, synced_at)
);

CREATE HYBRID TABLE IF NOT EXISTS feedback (
  id          NUMBER PRIMARY KEY DEFAULT shp_ids.NEXTVAL,
  created_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  last_at     TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  author      VARCHAR(64), name VARCHAR(80), email VARCHAR(320), role VARCHAR(10), division VARCHAR(20),
  kind        VARCHAR(10)  NOT NULL,                    -- idea | bug | content | other | crash
  body        VARCHAR(4000) NOT NULL DEFAULT '',
  app VARCHAR(20), place VARCHAR(200), model VARCHAR(120), device VARCHAR(300), screen VARCHAR(60), orientation VARCHAR(30), version VARCHAR(60),
  info        VARIANT,
  sig         VARCHAR(300),
  n           NUMBER NOT NULL DEFAULT 1,
  status      VARCHAR(10) NOT NULL DEFAULT 'new',       -- new working ready approved fixed done declined
  note        VARCHAR(2000), branch VARCHAR(100)
);

CREATE HYBRID TABLE IF NOT EXISTS forum_posts (
  id          NUMBER PRIMARY KEY DEFAULT shp_ids.NEXTVAL,
  created_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  author      VARCHAR(64)  NOT NULL,
  topic       VARCHAR(12)  NOT NULL DEFAULT 'general',  -- general sales recruiting products wins
  title       VARCHAR(140) NOT NULL,
  body        VARCHAR(4000) NOT NULL DEFAULT '',
  score       NUMBER NOT NULL DEFAULT 0,
  comments    NUMBER NOT NULL DEFAULT 0
);

CREATE HYBRID TABLE IF NOT EXISTS forum_comments (
  id          NUMBER PRIMARY KEY DEFAULT shp_ids.NEXTVAL,
  created_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  post        NUMBER NOT NULL,                          -- deleting the post deletes these
  parent      NUMBER,                                   -- a first-level comment, or null
  author      VARCHAR(64) NOT NULL,
  body        VARCHAR(2000) NOT NULL,
  score       NUMBER NOT NULL DEFAULT 0
);

CREATE HYBRID TABLE IF NOT EXISTS forum_votes (
  user_id     VARCHAR(64) NOT NULL,
  kind        VARCHAR(7)  NOT NULL,                     -- post | comment
  target      NUMBER      NOT NULL,
  v           NUMBER(1)   NOT NULL,                     -- 1 | -1
  created_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  PRIMARY KEY (user_id, kind, target)
);

CREATE HYBRID TABLE IF NOT EXISTS forum_reports (
  id          NUMBER PRIMARY KEY DEFAULT shp_ids.NEXTVAL,
  created_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  reporter    VARCHAR(64),
  kind        VARCHAR(7)  NOT NULL,
  target      NUMBER      NOT NULL,
  post        NUMBER,
  about       VARCHAR(64),
  reason      VARCHAR(15) NOT NULL,                     -- profanity inappropriate false other
  note        VARCHAR(500) NOT NULL DEFAULT '',
  snap        VARCHAR(600) NOT NULL DEFAULT '',
  status      VARCHAR(10) NOT NULL DEFAULT 'open',      -- open removed dismissed
  handled_by  VARCHAR(64),
  handled_at  TIMESTAMP_TZ
);

-- Permissions (Admin > Permissions, DATA_CONTRACT.md section 9): one row per switch an owner moved off its default (on).
-- Everyone reads role:/div: rows and their own user: row (admins and owners all); only owners write (enforce in the service).
CREATE TABLE IF NOT EXISTS perm_rules (
  feature     VARCHAR(24) NOT NULL,                     -- pitch recruit pulse book cal calls forum doors rec ann fp3d fppv fpbe fmdel ...
  scope       VARCHAR(80) NOT NULL,                     -- role:<role>, div:<division> or user:<person id> (that person alone)
  allowed     BOOLEAN NOT NULL,
  updated_at  TIMESTAMP_TZ NOT NULL DEFAULT CURRENT_TIMESTAMP(),
  updated_by  VARCHAR(64),
  PRIMARY KEY (feature, scope)
);

-- The founding owner (fill in the id Pulse gives Ethan's sign-in):
-- INSERT INTO profiles (id, email, name, role, promoted, division, apps, watch)
--   (and set role_override = 'owner' on that row so the daily refresh keeps him owner)
--   SELECT '<ETHAN_PULSE_ID>', '<ETHAN_VIVINT_EMAIL>', 'Ethan', 'owner', FALSE, 'corporate',
--          PARSE_JSON('{"pitch":true,"recruit":true,"pulse":true,"book":true}'), PARSE_JSON('[]');
