import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ECOSYSTEM_SERVICES,
  ECOSYSTEM_CATEGORY_HUBS,
  ECOSYSTEM_PAGES,
  filterEcosystemServices,
  searchEcosystemCatalog,
} from '../src/components/home/ecosystemData';
import {
  matchEducationalEmail,
  isEducationalEmail,
  filterEducationSubscribers,
} from '../src/lib/newsletterEducation';
import {
  filterPublicBankAccounts,
  isBankAccountPubliclyVisible,
  mergeBankAccountLists,
  toPublicBankAccount,
} from '../src/lib/bankAccountsPublic';

test('1. TonyGists Forms exists cleanly in Ecosystem without duplicates and supports search/filters', () => {
  const formsMatches = ECOSYSTEM_SERVICES.filter(
    (s) => s.id === 'forms' || s.name.toLowerCase() === 'tonygists forms'
  );
  assert.equal(formsMatches.length, 1, 'TonyGists Forms must appear exactly once in ECOSYSTEM_SERVICES');

  const forms = formsMatches[0];
  assert.equal(forms.name, 'TonyGists Forms');
  assert.equal(forms.externalUrl, 'https://forms.tonygists.name.ng');
  assert.equal(forms.primaryCategory, 'Digital Tools');
  assert.ok(forms.categories.includes('Digital Tools'));
  assert.ok(forms.categories.includes('Productivity'));
  assert.equal(
    forms.description,
    'Create, manage, distribute and collect online forms, registrations, surveys and responses with ease.'
  );
  assert.equal(forms.primaryCtaLabel, 'Visit Platform');
  assert.equal(forms.featured, true);

  // Category filter checks
  const digitalTools = filterEcosystemServices(ECOSYSTEM_SERVICES, 'Digital Tools', '');
  assert.ok(digitalTools.some((s) => s.id === 'forms'));
  const productivity = filterEcosystemServices(ECOSYSTEM_SERVICES, 'Productivity', '');
  assert.ok(productivity.some((s) => s.id === 'forms'));
  const allServices = filterEcosystemServices(ECOSYSTEM_SERVICES, 'All Services', '');
  assert.equal(allServices.filter((s) => s.id === 'forms').length, 1);

  // Deduplication safeguard even if caller injects duplicate entries
  const withDup = filterEcosystemServices([...ECOSYSTEM_SERVICES, { ...forms }], 'All Services', '');
  assert.equal(withDup.filter((s) => s.name === 'TonyGists Forms').length, 1);

  // Search checks
  assert.ok(filterEcosystemServices(ECOSYSTEM_SERVICES, 'All Services', 'forms').some((s) => s.id === 'forms'));
  assert.ok(filterEcosystemServices(ECOSYSTEM_SERVICES, 'All Services', 'surveys').some((s) => s.id === 'forms'));
  assert.ok(filterEcosystemServices(ECOSYSTEM_SERVICES, 'All Services', 'forms.tonygists.name.ng').some((s) => s.id === 'forms'));
  assert.ok(searchEcosystemCatalog('TonyGists Forms').services.some((s) => s.id === 'forms'));
  assert.ok(ECOSYSTEM_CATEGORY_HUBS.some((h) => h.platforms.includes('TonyGists Forms')));
  assert.ok(ECOSYSTEM_PAGES.some((p) => p.name === 'TonyGists Forms' && p.categoryTag === 'Digital Tools'));
});

test('2. Education email matching accurately identifies academic/institutional addresses without false positives', () => {
  const positiveCases = [
    'admin@cloverhallsschool.com',
    'INFO@UNIVERSITY.EDU',
    'admissions@schoolname.edu.ng',
    'registrar@college.ac.ng',
    'principal@academy.org',
    'dean@institute.edu.uk',
    'bursar@myschools.com',
    'admin@educationcentre.com',
    'hello@educationalhub.ng',
    'portal@brightfuture.sch.ng',
    'info@oxford.ac.uk',
    'office@stem.ac',
  ];

  for (const email of positiveCases) {
    assert.equal(isEducationalEmail(email), true, `Expected ${email} to match Education audience`);
    const match = matchEducationalEmail(email);
    assert.ok(match.matchedIndicators.length >= 1);
  }

  const negativeCases = [
    'isaac@gmail.com',
    'schedule@yahoo.com',
    'contact@tonygists.name.ng',
    'grace.smith@outlook.com',
    'michael@techcorp.io',
    'not-an-email',
    '',
  ];

  for (const email of negativeCases) {
    assert.equal(isEducationalEmail(email), false, `Did NOT expect ${email} to match Education audience`);
  }
});

test('3. filterEducationSubscribers filters live subscriber records, deduplicates, excludes unsubscribed/suppressed, and honors manual exclusions', () => {
  const liveSubscribers = [
    { id: '1', email: 'Admin@CloverHallsSchool.com', name: 'Clover Halls', subscribed: true, status: 'active' },
    { id: '2', email: 'admin@cloverhallsschool.com', name: 'Clover Duplicate', subscribed: true, status: 'active' },
    { id: '3', email: 'admissions@schoolname.edu.ng', subscribed: true, status: 'active' },
    { id: '4', email: 'registrar@college.ac.ng', subscribed: false, status: 'unsubscribed' },
    { id: '5', email: 'bounced@university.edu', subscribed: true, status: 'bounced' },
    { id: '6', email: 'deleted@academy.org', subscribed: true, status: 'deleted' },
    { id: '7', email: 'suppressed@educationcentre.com', subscribed: true, status: 'active' },
    { id: '8', email: 'isaac@gmail.com', subscribed: true, status: 'active' },
    { id: '9', email: 'schedule@yahoo.com', subscribed: true, status: 'active' },
    { id: '10', email: 'principal@brightfuture.sch.ng', subscribed: true, status: 'active', isDeleted: true },
  ];

  const suppressionMap: Record<string, any> = {
    'suppressed@educationcentre.com': { email: 'suppressed@educationcentre.com', reason: 'unsubscribed' },
  };

  const result = filterEducationSubscribers(liveSubscribers, { suppressionMap });
  assert.deepEqual(
    result.recipients.map((r) => r.email),
    ['admin@cloverhallsschool.com', 'admissions@schoolname.edu.ng']
  );
  assert.equal(result.eligibleCount, 2);
  assert.equal(result.unsubscribedExcludedCount, 3);
  assert.ok(result.excludedUnsubscribedEmails.includes('registrar@college.ac.ng'));
  assert.ok(result.excludedUnsubscribedEmails.includes('bounced@university.edu'));
  assert.ok(result.excludedUnsubscribedEmails.includes('suppressed@educationcentre.com'));

  // Manual exclusion by admin before dispatch
  const afterRemoval = filterEducationSubscribers(liveSubscribers, {
    suppressionMap,
    excludedEmails: ['admin@cloverhallsschool.com'],
  });
  assert.deepEqual(afterRemoval.recipients.map((r) => r.email), ['admissions@schoolname.edu.ng']);
  assert.equal(afterRemoval.eligibleCount, 1);
});

test('4. Bank accounts public filtering includes active sorted accounts, hides inactive/unverified/deleted, and strips sensitive fields', () => {
  const rawAccounts = [
    {
      id: 'bank_2',
      bankName: 'GTBank Plc',
      accountName: 'TonyGists Media & Tech Hub',
      accountNumber: '0234567891',
      sortCode: '058152010',
      instructions: 'Use name as remark',
      isActive: true,
      displayOrder: 2,
      createdAt: '2026-12-02T10:00:00Z',
      updatedBy: 'secret-admin@tonygists.name.ng',
      internalMemo: 'Internal reconciliation notes',
    },
    {
      id: 'bank_1',
      bankName: 'Access Bank Plc',
      accountName: 'TonyGists Media & Tech Hub',
      accountNumber: '0123456789',
      swiftCode: 'ABNGNGLA',
      instructions: 'Send transfer receipt',
      isActive: true,
      displayOrder: 1,
      createdAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'bank_inactive',
      bankName: 'Zenith Bank',
      accountName: 'Disabled Account',
      accountNumber: '9999999999',
      isActive: false,
      displayOrder: 0,
    },
    {
      id: 'bank_deleted',
      bankName: 'First Bank',
      accountName: 'Deleted Account',
      accountNumber: '8888888888',
      isActive: true,
      isDeleted: true,
    },
    {
      id: 'bank_unverified',
      bankName: 'UBA',
      accountName: 'Pending Verification',
      accountNumber: '7777777777',
      isActive: true,
      verified: false,
    },
    {
      id: 'bank_incomplete',
      bankName: 'Empty Acc',
      accountName: 'Test',
      accountNumber: '',
      isActive: true,
    },
  ];

  assert.equal(isBankAccountPubliclyVisible(rawAccounts[0]), true);
  assert.equal(isBankAccountPubliclyVisible(rawAccounts[2]), false);
  assert.equal(isBankAccountPubliclyVisible(rawAccounts[3]), false);
  assert.equal(isBankAccountPubliclyVisible(rawAccounts[4]), false);
  assert.equal(isBankAccountPubliclyVisible(rawAccounts[5]), false);

  const publicAccounts = filterPublicBankAccounts(rawAccounts);
  assert.equal(publicAccounts.length, 2);
  assert.deepEqual(
    publicAccounts.map((a) => a.id),
    ['bank_1', 'bank_2']
  );

  // Sensitive internal fields stripped from public output
  const projected: any = toPublicBankAccount(rawAccounts[0]);
  assert.equal(projected.updatedBy, undefined);
  assert.equal(projected.internalMemo, undefined);
  assert.equal(projected.sortCode, '058152010');

  // Merging newer toggle/edit hides deactivated account immediately
  const merged = mergeBankAccountLists(rawAccounts, [
    {
      id: 'bank_1',
      bankName: 'Access Bank Plc',
      accountName: 'TonyGists Media & Tech Hub',
      accountNumber: '0123456789',
      isActive: false,
      updatedAt: '2026-12-22T12:00:00Z',
    },
  ]);
  const publicAfterDisable = filterPublicBankAccounts(merged);
  assert.deepEqual(publicAfterDisable.map((a) => a.id), ['bank_2']);
});
