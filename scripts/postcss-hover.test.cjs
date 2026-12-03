const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const postcss = require('postcss');
const hoverPlugin = require('./postcss-hover.cjs');

test('changes to the hover plugin or its policy invalidate cached stylesheets', async () => {
  const from = path.join(__dirname, 'fixture.css');
  const result = await postcss([hoverPlugin()]).process('.button:hover { opacity: 1 }', { from });
  const dependencies = result.messages.filter(message => message.type === 'dependency' && message.parent === from);

  assert.deepEqual(new Set(dependencies.map(message => message.file)), new Set([
    require.resolve('./postcss-hover.cjs'),
    require.resolve('../src/styles/hover-policy'),
  ]));
  assert.match(result.css, /@media \(hover: hover\) and \(pointer: fine\)/);
});
