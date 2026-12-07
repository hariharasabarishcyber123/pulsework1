const assert = require('node:assert/strict');
const test = require('node:test');
const attachmentDisposition = require('../src/utils/attachmentDisposition');

test('attachment filenames use RFC 5987 encoding without raw header controls', () => {
  const header = attachmentDisposition('rapport (été).pdf\r\nX-Injected: yes');

  assert.match(header, /^attachment; filename\*=UTF-8''/);
  assert.ok(header.includes('%20%28%C3%A9t%C3%A9%29.pdf%0D%0AX-Injected%3A%20yes'));
  assert.equal(/[\r\n]/.test(header), false);
});
