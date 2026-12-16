-- Fill in last names for accounts that only have a first name (Ethan, 2026-12-16).
-- The last name comes from the Vivint email (first.last@vivint.com, trailing numbers dropped).
-- Each row only changes if the name is still exactly what it was when this list was made,
-- so anyone who has fixed their own name since is left alone. Run once; running again changes nothing.
begin;
update public.profiles p set name = v.new_name
from (values
  ('7b5c0fbe-162c-41b3-ae16-6a5e279a3218'::uuid, 'Adrian',   'Adrian Ramirez'),
  ('032e4022-2779-4e5f-8030-806a98840d96'::uuid, 'Benjamin', 'Benjamin Gordon'),
  ('c0fb6c11-60ce-4b7c-b3e6-44f6537b00e9'::uuid, 'Colin',    'Colin Skillings'),
  ('e5911387-e0e4-4b1a-867d-c8a715425f19'::uuid, 'Diego',    'Diego Giron'),
  ('5d7dcbc5-29a2-4d7f-af4e-5f2351818bb1'::uuid, 'Jace',     'Jace Vonk'),
  ('c7c3aa62-23ce-496f-ba22-b5c26b4e2e87'::uuid, 'Jay',      'Jay Roberts'),
  ('541dc8f6-e4d5-4214-bb0b-3c18c0c2e2af'::uuid, 'Jesse',    'Jesse Alexander'),
  ('81e77610-a05f-4ccd-8c76-ad9a4f302199'::uuid, 'Joshua',   'Joshua Lazaro'),
  ('1ab94bd4-74e7-4eb3-ad8a-21f3ddfa4f10'::uuid, 'Juliane',  'Juliane Spedalieri'),
  ('a076f560-462a-4b24-8395-5bfaa28add30'::uuid, 'Keith',    'Keith Terrel'),
  ('d2ddd3b5-b6e0-44b3-ab27-b3fcb81fcdd8'::uuid, 'Kristyn',  'Kristyn Reyna'),
  ('2f8ee36b-1f73-47ec-9963-047c6749ea94'::uuid, 'Kyden',    'Kyden Bailey'),
  ('80ef0505-cb13-4097-bc6b-8c1965089568'::uuid, 'Marcus',   'Marcus Stroman'),
  ('3db856c8-ff17-4beb-9e68-fc2b223364d1'::uuid, 'Maverick', 'Maverick Gardner'),
  ('1fe2acc5-3888-42bc-a559-2a0c8d5602d6'::uuid, 'Raymond',  'Raymond Probst'),
  ('9db1c0e0-70c4-44cf-b211-98aa9f982085'::uuid, 'Seth',     'Seth Poulin'),
  ('8c2c78ef-2af5-431f-8e66-897e5c461165'::uuid, 'Trey',     'Trey Kelsch'),
  ('54a67522-e85a-4891-b532-6b2ee9ef4282'::uuid, 'Will',     'Will Wasserman'),
  -- typed as one word, the email confirms the split
  ('356af7d6-8441-4ed9-9766-5b1634433da1'::uuid, 'MarioAguirre', 'Mario Aguirre')
) as v(id, old_name, new_name)
where p.id = v.id and p.name = v.old_name;
commit;
-- Left alone (the email doesn't give a clear last name; the app asks them):
--   "Dylan"   dylan.vivint@vivint.com   ("vivint" is not a last name)
--   "Spiegel" matthew.spiegel@vivint.com (the saved name is the last name; the app will suggest "Matthew Spiegel")
