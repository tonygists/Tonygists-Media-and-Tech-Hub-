import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import worker from '../worker';
import { onRequest as pagesOnRequest } from '../functions/api/[[catchall]]';
import {
  computeEffectivePopupStatus,
  resolvePopupCtaHref,
  validateAndBuildWebsitePopup,
} from '../src/lib/popupHelpers';
import { PopupManagementSection } from '../src/components/views/admin/PopupManagementSection';
import { PublicWebsitePopup } from '../src/components/PublicWebsitePopup';

const TEST_ADMIN_KEY = 'test-admin-api-key-popups-2026';

/**
 * In-memory relational SQL mock supporting parameterized prepared statements
 * on the `website_popups` table and fallback `documents` queries.
 */
function createPopupMockD1() {
  const popupsTable = new Map<string, any>();

  return {
    popupsTable,
    prepare(sql: string) {
      const bound: any[] = [];
      const stmt = {
        bind(...args: any[]) {
          bound.length = 0;
          bound.push(...args);
          return stmt;
        },
        async run() {
          const upper = sql.toUpperCase();
          if (upper.includes('INSERT INTO WEBSITE_POPUPS')) {
            const [
              id, title, headline, description, banner_image, logo,
              button_text, button_action_type, button_destination, email_subject, open_in_new_tab,
              popup_status, is_enabled, display_delay, display_frequency, start_date, end_date,
              background_color, button_color, button_text_color, text_color, font_family,
              popup_width, popup_height, border_radius, close_on_overlay_click,
              created_by, updated_by, created_at, updated_at,
            ] = bound;

            const existing = popupsTable.get(String(id));
            popupsTable.set(String(id), {
              id,
              title,
              headline,
              description,
              banner_image,
              logo,
              button_text,
              button_action_type,
              button_destination,
              email_subject,
              open_in_new_tab,
              popup_status,
              is_enabled,
              display_delay,
              display_frequency,
              start_date,
              end_date,
              background_color,
              button_color,
              button_text_color,
              text_color,
              font_family,
              popup_width,
              popup_height,
              border_radius,
              close_on_overlay_click,
              created_by: existing?.created_by || created_by,
              updated_by,
              created_at: existing?.created_at || created_at,
              updated_at,
            });
          } else if (upper.includes('DELETE FROM WEBSITE_POPUPS')) {
            const [id] = bound;
            popupsTable.delete(String(id));
          }
          return { success: true };
        },
        async first() {
          const upper = sql.toUpperCase();
          if (upper.includes('FROM WEBSITE_POPUPS') && bound.length >= 1) {
            return popupsTable.get(String(bound[0])) || null;
          }
          return null;
        },
        async all() {
          const upper = sql.toUpperCase();
          if (upper.includes('FROM WEBSITE_POPUPS')) {
            const rows = Array.from(popupsTable.values()).sort(
              (a, b) => Date.parse(b.updated_at || '0') - Date.parse(a.updated_at || '0')
            );
            return { results: rows };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
    async batch(stmts: any[]) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

test('1. Popup validation enforces safe image URLs, valid destinations, and schedule rules', () => {
  const unsafeBanner = validateAndBuildWebsitePopup({
    payload: {
      title: 'Bad Banner',
      headline: 'Hello',
      banner_image: 'javascript:alert(1)',
      button_action_type: 'WEBSITE',
      button_destination: 'https://example.com',
    },
  });
  assert.equal(unsafeBanner.ok, false);

  const unsafeDest = validateAndBuildWebsitePopup({
    payload: {
      title: 'Bad CTA',
      headline: 'Hello',
      button_action_type: 'WEBSITE',
      button_destination: 'javascript:alert(document.cookie)',
    },
  });
  assert.equal(unsafeDest.ok, false);

  const emailBuilt = validateAndBuildWebsitePopup({
    payload: {
      title: 'Sales Offer',
      headline: '30% Off',
      button_action_type: 'EMAIL',
      button_destination: 'sales@hotelogix-demo.com',
      email_subject: 'Christmas Deal',
      popup_status: 'published',
    },
  });
  assert.equal(emailBuilt.ok, true);
  if (emailBuilt.ok) {
    assert.equal(
      resolvePopupCtaHref(emailBuilt.popup).href,
      'mailto:sales@hotelogix-demo.com?subject=Christmas%20Deal'
    );
  }

  const phoneBuilt = validateAndBuildWebsitePopup({
    payload: {
      title: 'Call Desk',
      headline: 'Book Direct',
      button_action_type: 'PHONE',
      button_destination: '+234 (800) 555-0199',
    },
  });
  assert.equal(phoneBuilt.ok, true);
  if (phoneBuilt.ok) {
    assert.equal(resolvePopupCtaHref(phoneBuilt.popup).href, 'tel:+2348005550199');
  }

  // Schedule expiration checks
  assert.equal(
    computeEffectivePopupStatus({
      popup_status: 'published',
      is_enabled: true,
      start_date: '2026-01-01T00:00:00.000Z',
      end_date: '2026-02-01T00:00:00.000Z',
    }, Date.parse('2026-03-01T00:00:00.000Z')),
    'expired'
  );
  assert.equal(
    computeEffectivePopupStatus({
      popup_status: 'published',
      is_enabled: true,
      start_date: '2027-01-01T00:00:00.000Z',
      end_date: null,
    }, Date.parse('2026-12-24T00:00:00.000Z')),
    'scheduled'
  );
});

test('2. End-to-end Worker & Pages lifecycle: auth checks, draft -> publish -> edit -> disable -> delete sync', async () => {
  const mockDb = createPopupMockD1();
  const env: any = {
    DB: mockDb,
    APPSTORE_SYNC_API_KEY: TEST_ADMIN_KEY,
    FIREBASE_PROJECT_ID: 'demo-proj',
  };
  const authHeaders = {
    'Content-Type': 'application/json',
    'x-api-key': TEST_ADMIN_KEY,
  };

  // Security: Public visitor cannot list all popups or mutate anything
  const unauthList = await worker.fetch(new Request('https://www.tonygists.name.ng/api/popups'), env, {});
  assert.equal(unauthList.status, 401);

  const unauthCreate = await pagesOnRequest({
    request: new Request('https://www.tonygists.name.ng/api/popups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Unauthorized', headline: 'Bad', button_destination: 'https://x.com' }),
    }),
    env,
  });
  assert.equal(unauthCreate.status, 401);

  const publicWrite = await worker.fetch(
    new Request('https://www.tonygists.name.ng/api/popups/public', { method: 'POST' }),
    env,
    {}
  );
  assert.equal(publicWrite.status, 405);

  // Admin creates Draft popup -> Public API returns null
  const createDraftRes = await worker.fetch(
    new Request('https://www.tonygists.name.ng/api/popups', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Hotelogix Christmas Deal',
        headline: 'Save 30% This Festive Season',
        description: 'Upgrade operations before December 31.',
        banner_image: '/images/promo-popup-banner.jpg',
        button_text: 'Get Festive Offer',
        button_action_type: 'WEBSITE',
        button_destination: 'https://www.tonygists.name.ng/contact',
        popup_status: 'draft',
        display_delay: 3,
        display_frequency: 'once_per_session',
        background_color: '#FFFFFF',
        button_color: '#B91C1C',
        text_color: '#0F172A',
      }),
    }),
    env,
    {}
  );
  assert.equal(createDraftRes.status, 201);
  const createdDraft: any = await createDraftRes.json();
  const popupId = createdDraft.popup.id;

  const publicWhileDraftRes = await pagesOnRequest({
    request: new Request('https://www.tonygists.name.ng/api/popups/public'),
    env,
  });
  assert.equal(publicWhileDraftRes.status, 200);
  const publicWhileDraft: any = await publicWhileDraftRes.json();
  assert.equal(publicWhileDraft.popup, null);

  // Admin publishes popup -> Public API immediately returns published popup without admin fields
  const publishRes = await worker.fetch(
    new Request(`https://www.tonygists.name.ng/api/popups/${popupId}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ popup_status: 'published', is_enabled: true }),
    }),
    env,
    {}
  );
  assert.equal(publishRes.status, 200);

  const publicAfterPublishRes = await pagesOnRequest({
    request: new Request('https://www.tonygists.name.ng/api/popups/public'),
    env,
  });
  assert.equal(publicAfterPublishRes.status, 200);
  const publicAfterPublish: any = await publicAfterPublishRes.json();
  assert.equal(publicAfterPublish.popup.id, popupId);
  assert.equal(publicAfterPublish.popup.headline, 'Save 30% This Festive Season');
  assert.equal(publicAfterPublish.popup.created_by, undefined);

  // Admin edits image & switches CTA to EMAIL -> Public API updates immediately
  const editRes = await pagesOnRequest({
    request: new Request(`https://www.tonygists.name.ng/api/popups/${popupId}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        headline: 'Updated New Year 40% Savings',
        banner_image: '/api/uploads/new-holiday-banner.jpg',
        button_action_type: 'EMAIL',
        button_destination: 'bookings@tonygists.name.ng',
        button_text: 'Email Our Desk',
      }),
    }),
    env,
  });
  assert.equal(editRes.status, 200);

  const publicAfterEditRes = await worker.fetch(
    new Request('https://www.tonygists.name.ng/api/popups/public'),
    env,
    {}
  );
  const publicAfterEdit: any = await publicAfterEditRes.json();
  assert.equal(publicAfterEdit.popup.headline, 'Updated New Year 40% Savings');
  assert.equal(publicAfterEdit.popup.banner_image, '/api/uploads/new-holiday-banner.jpg');
  assert.equal(publicAfterEdit.popup.button_action_type, 'EMAIL');
  assert.equal(publicAfterEdit.popup.button_destination, 'bookings@tonygists.name.ng');

  // Admin disables popup -> Public API returns null immediately
  const disableRes = await worker.fetch(
    new Request(`https://www.tonygists.name.ng/api/popups/${popupId}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ popup_status: 'disabled', is_enabled: false }),
    }),
    env,
    {}
  );
  assert.equal(disableRes.status, 200);

  const publicAfterDisableRes = await pagesOnRequest({
    request: new Request('https://www.tonygists.name.ng/api/popups/public'),
    env,
  });
  const publicAfterDisable: any = await publicAfterDisableRes.json();
  assert.equal(publicAfterDisable.popup, null);

  // Admin deletes popup -> Public API & Admin listing reflect deletion
  const deleteRes = await pagesOnRequest({
    request: new Request(`https://www.tonygists.name.ng/api/popups/${popupId}`, {
      method: 'DELETE',
      headers: authHeaders,
    }),
    env,
  });
  assert.equal(deleteRes.status, 200);

  const adminListAfterDelete: any = await (
    await worker.fetch(new Request('https://www.tonygists.name.ng/api/popups', { headers: authHeaders }), env, {})
  ).json();
  assert.equal(adminListAfterDelete.popups.length, 0);
});

test('3. Admin PopupManagementSection & PublicWebsitePopup SSR render cleanly', () => {
  const adminHtml = renderToStaticMarkup(React.createElement(PopupManagementSection, { isDarkMode: true }));
  assert.ok(adminHtml.includes('Popup Management'));
  assert.ok(adminHtml.includes('Create Popup'));

  const publicHtml = renderToStaticMarkup(React.createElement(PublicWebsitePopup, { disabled: false }));
  assert.equal(publicHtml, '');
});
