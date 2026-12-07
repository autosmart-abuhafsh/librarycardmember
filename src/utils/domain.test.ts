import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonthsToIsoDate,
  buildQrVerificationPayload,
  calculateA4CardGrid,
  filterAndSortLibrary,
  filterMembers,
  generateNextMemberId,
  generateSecureInitialPassword,
  getMemberCardReadiness,
  isAdminPortalPath,
  isValidGasWebAppUrl,
  isValidHttpUrl,
  normalizeMemberId,
  normalizeUsername,
} from './domain';
import type { LibraryItem, UserProfile } from '../types';

test('isValidHttpUrl allows http and https while blocking dangerous schemes', () => {
  assert.equal(isValidHttpUrl('https://scholar.google.com'), true);
  assert.equal(isValidHttpUrl('http://localhost:3000/docs'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isValidHttpUrl('not-a-url'), false);
  assert.equal(isValidHttpUrl(''), false);
});

test('isValidGasWebAppUrl accepts valid Google Apps Script HTTPS URLs and rejects others', () => {
  assert.equal(
    isValidGasWebAppUrl('https://script.google.com/macros/s/AKfycbx12345/exec'),
    true
  );
  assert.equal(isValidGasWebAppUrl('http://script.google.com/macros/s/abc/exec'), false);
  assert.equal(isValidGasWebAppUrl('https://evil.example.com/macros/s/abc/exec'), false);
  assert.equal(isValidGasWebAppUrl(''), false);
});

test('isAdminPortalPath identifies /admin routes and ?portal=admin cleanly', () => {
  assert.equal(isAdminPortalPath('/admin'), true);
  assert.equal(isAdminPortalPath('/admin/'), true);
  assert.equal(isAdminPortalPath('/admin-login'), true);
  assert.equal(isAdminPortalPath('/', '?portal=admin'), true);
  assert.equal(isAdminPortalPath('/'), false);
  assert.equal(isAdminPortalPath('/member'), false);
});

test('normalizeMemberId and normalizeUsername sanitize inputs cleanly', () => {
  assert.equal(normalizeMemberId(' asm-2026-001! '), 'ASM-2026-001');
  assert.equal(normalizeUsername(' Budi.Santoso! '), 'budi.santoso');
});

test('generateNextMemberId increments sequentially for the given year', () => {
  assert.equal(generateNextMemberId([], 2026), 'ASM-2026-0001');
  assert.equal(generateNextMemberId(['ASM-2026-0001', 'ASM-2026-0009', 'ADMIN-0001'], 2026), 'ASM-2026-0010');
});

test('generateSecureInitialPassword creates strong password of expected length', () => {
  const pwd = generateSecureInitialPassword(12);
  assert.equal(pwd.length, 12);
  assert.match(pwd, /[A-Z]/);
  assert.match(pwd, /[a-z]/);
  assert.match(pwd, /[0-9]/);
});

test('addMonthsToIsoDate computes valid expiry dates', () => {
  assert.equal(addMonthsToIsoDate('2026-01-15', 12), '2027-01-15');
  assert.equal(addMonthsToIsoDate('2026-01-15', 0), '');
});

test('filterAndSortLibrary filters by published, category, search and sorts correctly', () => {
  const sample: LibraryItem[] = [
    {
      id: '1',
      title: 'Zebra Docs',
      categoryId: 'cat-docs',
      url: 'https://zebra.test',
      shortDescription: 'Dokumentasi',
      fullDescription: 'Lengkap',
      thumbnailURL: '',
      icon: 'FileText',
      badge: '',
      isPublished: true,
      isFeatured: false,
      sortOrder: 2,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: '2',
      title: 'Alpha AI',
      categoryId: 'cat-ai',
      url: 'https://alpha.test',
      shortDescription: 'Platform riset AI',
      fullDescription: 'Riset',
      thumbnailURL: '',
      icon: 'Bot',
      badge: 'Unggulan',
      isPublished: true,
      isFeatured: true,
      sortOrder: 5,
      createdAt: '2026-02-01T00:00:00Z',
      updatedAt: '2026-02-01T00:00:00Z',
    },
    {
      id: '3',
      title: 'Hidden Draft',
      categoryId: 'cat-ai',
      url: 'https://draft.test',
      shortDescription: 'Belum terbit',
      fullDescription: '',
      thumbnailURL: '',
      icon: 'Bot',
      badge: '',
      isPublished: false,
      isFeatured: false,
      sortOrder: 1,
      createdAt: '2026-03-01T00:00:00Z',
      updatedAt: '2026-03-01T00:00:00Z',
    },
  ];

  const publishedOnly = filterAndSortLibrary(sample, { onlyPublished: true, sortBy: 'order' });
  assert.equal(publishedOnly.length, 2);
  assert.equal(publishedOnly[0].id, '2'); // featured first

  const aiSearch = filterAndSortLibrary(sample, { onlyPublished: true, categoryId: 'cat-ai', search: 'riset' });
  assert.equal(aiSearch.length, 1);
  assert.equal(aiSearch[0].title, 'Alpha AI');

  const alphaSorted = filterAndSortLibrary(sample, { onlyPublished: true, sortBy: 'az' });
  assert.equal(alphaSorted[0].title, 'Alpha AI');
  assert.equal(alphaSorted[1].title, 'Zebra Docs');
});

test('filterMembers filters by status and search term', () => {
  const members: UserProfile[] = [
    {
      uid: '1',
      memberId: 'ASM-2026-0001',
      username: 'siti.rahma',
      fullName: 'Siti Rahmawati',
      email: 'siti@example.com',
      phone: '08123',
      photoURL: '',
      role: 'member',
      memberCategory: 'Premium',
      joinDate: '2026-01-10',
      expiryDate: '2027-01-10',
      status: 'Active',
      createdAt: '2026-01-10T00:00:00Z',
      updatedAt: '2026-01-10T00:00:00Z',
    },
    {
      uid: '2',
      memberId: 'ASM-2026-0002',
      username: 'andi.w',
      fullName: 'Andi Wijaya',
      email: '',
      phone: '',
      photoURL: '',
      role: 'member',
      memberCategory: 'Reguler',
      joinDate: '2026-01-12',
      expiryDate: '',
      status: 'Suspended',
      createdAt: '2026-01-12T00:00:00Z',
      updatedAt: '2026-01-12T00:00:00Z',
    },
  ];

  assert.equal(filterMembers(members, { status: 'Active' }).length, 1);
  assert.equal(filterMembers(members, { search: 'ASM-2026-0002' })[0].fullName, 'Andi Wijaya');
});

test('calculateA4CardGrid places CR80 cards accurately on A4 sheet', () => {
  const grid = calculateA4CardGrid(12, 8);
  assert.equal(grid.columns, 2);
  assert.equal(grid.rows, 4);
  assert.equal(grid.cardsPerPage, 8);
  assert.equal(grid.fitsPage, true);
  assert.equal(grid.positions.length, 8);
});

test('buildQrVerificationPayload and getMemberCardReadiness behave consistently', () => {
  const readinessOk = getMemberCardReadiness({
    fullName: 'Budi Santoso',
    memberId: 'ASM-2026-0001',
    joinDate: '2026-01-01',
  });
  assert.equal(readinessOk.ready, true);

  const readinessMissing = getMemberCardReadiness({
    fullName: '',
    memberId: 'ASM-2026-0001',
    joinDate: '',
  });
  assert.equal(readinessMissing.ready, false);
  assert.deepEqual(readinessMissing.missingFields, ['Nama Lengkap', 'Tanggal Bergabung']);

  const payload = JSON.parse(
    buildQrVerificationPayload({
      memberId: 'ASM-2026-0001',
      fullName: 'Budi Santoso',
      memberCategory: 'Premium',
      status: 'Active',
      expiryDate: '',
    })
  );
  assert.equal(payload.issuer, 'AUTOSMART EDUCATION SERVICE');
  assert.equal(payload.validUntil, 'PERMANENT');
});
