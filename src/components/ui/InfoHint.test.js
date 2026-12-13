import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import InfoHint from './InfoHint.tsx';

test('help is initially collapsed, separately actionable, and linked to its content', () => {
  const html = renderToStaticMarkup(createElement('div', null,
    createElement('button', { type: 'button' }, 'Attack'),
    createElement(InfoHint, { label: 'Move details' }, createElement('p', null, 'Builds three charges.'))));
  assert.match(html, /aria-label="Move details"/);
  assert.match(html, /aria-expanded="false"/);
  const controls = html.match(/aria-controls="([^"]+)"/)[1];
  assert.ok(html.includes(`id="${controls}" hidden="" data-help-content="true"`));
  assert.equal((html.match(/<button/g) ?? []).length, 2);
  assert.doesNotMatch(html, /<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/);
  assert.match(html, /Builds three charges\./);
});

test('each hint has a distinct accessible content ID', () => {
  const html = renderToStaticMarkup(createElement('div', null,
    ...['Field', 'Move', 'Enemy'].map(label => createElement(InfoHint, { key: label, label }, label))));
  const ids = [...html.matchAll(/aria-controls="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, 3);
});
