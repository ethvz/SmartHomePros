// First + last name rules and the email-based last-name guess (connect/poc/shp-data.js). Run: node tools/tests/names_test.mjs
import fs from 'fs'; import assert from 'assert';
const s = fs.readFileSync(new URL('../../connect/poc/shp-data.js', import.meta.url), 'utf8');
const f = new Function(s.slice(s.indexOf('  function sq('), s.indexOf('  function checkUp(')) + 'return { nameParts, joinName, nameCheck, nameGuess };')();
const g = (n, e) => JSON.stringify(f.nameGuess(n, e));
assert.equal(g('Adrian', 'adrian.ramirez2@vivint.com'), '{"f":"Adrian","l":"Ramirez"}');
assert.equal(g('keith', 'Keith.Terrel@Vivint.com'), '{"f":"keith","l":"Terrel"}');
assert.equal(g('MarioAguirre', 'mario.aguirre1@vivint.com'), '{"f":"Mario","l":"Aguirre"}');
assert.equal(g('Spiegel', 'matthew.spiegel@vivint.com'), '{"f":"Matthew","l":"Spiegel"}');
assert.equal(g('Dylan', 'dylan.vivint@vivint.com'), 'null');
assert.equal(g('Bob', 'robert.smith@vivint.com'), 'null');
assert.equal(g('Ethan Jones', 'ethan.jones@vivint.com'), 'null');
assert.equal(f.nameCheck('Ethan', ''), 'Enter your last name');
assert.equal(f.nameCheck('', 'Jones'), 'Enter your first name');
assert.equal(f.nameCheck('Ethan', 'Jones'), '');
assert.equal(f.joinName(' Ana ', 'de  la Cruz'), 'Ana de la Cruz');
assert.deepEqual(f.nameParts('someone@vivint.com'), { f: '', l: '' });
console.log('names ok');
