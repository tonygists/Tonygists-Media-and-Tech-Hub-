import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  ECOSYSTEM_SERVICES,
  ECOSYSTEM_CATEGORY_HUBS,
  filterEcosystemServices,
  searchEcosystemCatalog,
} from '../src/components/home/ecosystemData';
import { ServiceCard } from '../src/components/home/ServiceCard';

test('1. TonyGists Weddings exists cleanly in ECOSYSTEM_SERVICES without altering existing platforms', () => {
  const weddingsMatches = ECOSYSTEM_SERVICES.filter(
    (s) => s.id === 'weddings' || s.name.toLowerCase() === 'tonygists weddings'
  );
  assert.equal(weddingsMatches.length, 1, 'TonyGists Weddings must appear exactly once');

  const weddings = weddingsMatches[0];
  assert.equal(weddings.name, 'TonyGists Weddings');
  assert.equal(weddings.externalUrl, 'https://wed.tonygists.name.ng');
  assert.equal(
    weddings.description,
    'Your complete wedding companion. Discover wedding inspiration, connect with vendors, explore wedding services, and plan your perfect celebration.'
  );
  assert.equal(weddings.primaryCtaLabel, 'Explore Platform');

  // Ensure existing hubs and prior platforms remain intact
  assert.equal(ECOSYSTEM_CATEGORY_HUBS.length, 6);
  const existingIds = [
    'talkio',
    'admin-portal',
    'keep',
    'appstore',
    'mail',
    'smart-test-hub',
    'copyright',
    'research',
    'portfolio',
    'video-call',
    'forms',
  ];
  for (const id of existingIds) {
    assert.ok(
      ECOSYSTEM_SERVICES.some((s) => s.id === id),
      `Existing platform "${id}" must remain intact`
    );
  }

  // Search & category filter checks
  assert.ok(filterEcosystemServices(ECOSYSTEM_SERVICES, 'All Services', 'weddings').some((s) => s.id === 'weddings'));
  assert.ok(filterEcosystemServices(ECOSYSTEM_SERVICES, 'All Services', 'wed.tonygists.name.ng').some((s) => s.id === 'weddings'));
  assert.ok(filterEcosystemServices(ECOSYSTEM_SERVICES, 'Creative & Technology', '').some((s) => s.id === 'weddings'));
  assert.ok(searchEcosystemCatalog('TonyGists Weddings').services.some((s) => s.id === 'weddings'));
});

test('2. HomeView renders TonyGists Weddings under One Ecosystem. Endless Possibilities. with new-tab link', () => {
  const homeViewSource = fs.readFileSync(
    path.join(process.cwd(), 'src', 'components', 'views', 'HomeView.tsx'),
    'utf8'
  );
  assert.ok(homeViewSource.includes('id="ecosystem-overview"'));
  assert.ok(homeViewSource.includes('One Ecosystem. Endless Possibilities.'));
  assert.ok(homeViewSource.includes('href="https://wed.tonygists.name.ng"'));
  assert.ok(homeViewSource.includes('TonyGists Weddings'));
  assert.ok(
    homeViewSource.includes(
      'Your complete wedding companion. Discover wedding inspiration, connect with vendors, explore wedding services, and plan your perfect celebration.'
    )
  );
  assert.ok(homeViewSource.includes('Explore Platform'));
  assert.ok(homeViewSource.includes('target="_blank"'));
  assert.ok(homeViewSource.includes('rel="noopener noreferrer"'));
});

test('3. ServiceCard renders TonyGists Weddings as a full-card new-tab link with Explore Platform CTA', () => {
  const weddings = ECOSYSTEM_SERVICES.find((s) => s.id === 'weddings')!;
  const html = renderToStaticMarkup(
    React.createElement(ServiceCard, {
      service: weddings,
      resolvedUrl: weddings.externalUrl,
      onNavigateInternal: () => {},
    })
  );

  assert.match(html, /^<a\s+[^>]*href="https:\/\/wed\.tonygists\.name\.ng"/);
  assert.ok(html.includes('target="_blank"'));
  assert.ok(html.includes('rel="noopener noreferrer"'));
  assert.ok(html.includes('TonyGists Weddings'));
  assert.ok(html.includes('Explore Platform'));
  assert.ok(
    html.includes(
      'Your complete wedding companion. Discover wedding inspiration, connect with vendors, explore wedding services, and plan your perfect celebration.'
    )
  );
  // Ensure no nested anchors inside the card anchor
  assert.equal((html.match(/<a\b/g) || []).length, 1);
});
