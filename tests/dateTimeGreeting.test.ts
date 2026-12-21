import assert from 'node:assert/strict';
import {
  extractUserFirstName,
  formatFullDashboardDate,
  formatLiveDigitalClock,
  formatTimezoneLabel,
  getGreetingByHour,
  getGreetingHourInZone,
} from '../src/lib/dateTimeGreeting';

// 1. Greeting switches automatically between Morning, Afternoon, and Evening
assert.equal(getGreetingByHour(0), 'Good Morning');
assert.equal(getGreetingByHour(7), 'Good Morning');
assert.equal(getGreetingByHour(11), 'Good Morning');
assert.equal(getGreetingByHour(12), 'Good Afternoon');
assert.equal(getGreetingByHour(15), 'Good Afternoon');
assert.equal(getGreetingByHour(16), 'Good Afternoon');
assert.equal(getGreetingByHour(17), 'Good Evening');
assert.equal(getGreetingByHour(21), 'Good Evening');
assert.equal(getGreetingByHour(23), 'Good Evening');

// 2. First name extraction from logged-in user profile
assert.equal(extractUserFirstName({ displayName: 'Tony Odijie', email: 'tonygists@gmail.com' }), 'Tony');
assert.equal(extractUserFirstName({ displayName: '  ada lovelace ', email: 'ada@example.com' }), 'Ada');
assert.equal(extractUserFirstName({ displayName: '', email: 'tony.odijie@example.com' }, 'Tony Odijie'), 'Tony');
assert.equal(extractUserFirstName({ displayName: null, email: 'chidi_okoro@example.com' }), 'Chidi');

// 3. Exact expected format for Monday, December 21, 2026 at 7:35:46 AM WAT (UTC+1)
// 7:35:46 AM WAT (UTC+1) = 06:35:46 UTC on Dec 21, 2026
const lagosMorningDate = new Date('2026-12-21T06:35:46Z');
assert.equal(getGreetingByHour(getGreetingHourInZone(lagosMorningDate, 'Africa/Lagos')), 'Good Morning');
assert.equal(formatFullDashboardDate(lagosMorningDate, 'Africa/Lagos'), 'Monday, December 21, 2026');
assert.equal(formatLiveDigitalClock(lagosMorningDate, 'Africa/Lagos'), '7:35:46 AM');
assert.equal(formatTimezoneLabel(lagosMorningDate, 'Africa/Lagos'), 'WAT (UTC+1)');

// 4. Afternoon & Evening transitions + PM clock formatting
const lagosAfternoonDate = new Date('2026-12-21T14:05:09Z'); // 3:05:09 PM WAT
assert.equal(getGreetingByHour(getGreetingHourInZone(lagosAfternoonDate, 'Africa/Lagos')), 'Good Afternoon');
assert.equal(formatLiveDigitalClock(lagosAfternoonDate, 'Africa/Lagos'), '3:05:09 PM');

const lagosEveningDate = new Date('2026-12-21T18:45:00Z'); // 7:45:00 PM WAT
assert.equal(getGreetingByHour(getGreetingHourInZone(lagosEveningDate, 'Africa/Lagos')), 'Good Evening');
assert.equal(formatLiveDigitalClock(lagosEveningDate, 'Africa/Lagos'), '7:45:00 PM');

// 5. Automatic timezone detection for global users
assert.equal(formatTimezoneLabel(lagosMorningDate, 'America/Los_Angeles'), 'PST (UTC-8)');
assert.equal(formatTimezoneLabel(lagosMorningDate, 'America/New_York'), 'EST (UTC-5)');
assert.equal(formatTimezoneLabel(lagosMorningDate, 'Europe/London'), 'GMT (UTC+0)');
assert.equal(formatTimezoneLabel(lagosMorningDate, 'Asia/Kolkata'), 'IST (UTC+5:30)');
assert.equal(formatTimezoneLabel(lagosMorningDate, 'Asia/Tokyo'), 'JST (UTC+9)');

console.log('ALL DASHBOARD GREETING, DATE, CLOCK & TIMEZONE TESTS PASSED ✅');
