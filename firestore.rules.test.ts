/**
 * Security Rules Verification Suite — Dirty Dozen Adversarial Payloads
 * Intended for verification against Firebase Local Emulator (@firebase/rules-unit-testing).
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: 'users' | 'meetings' | 'actionItems' | 'decisions';
  operation: 'create' | 'update' | 'get' | 'list';
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Meeting Create',
    collection: 'meetings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Attacker attempts to create a meeting with ownerId set to victim UID.'
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Create',
    collection: 'meetings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Payload includes undeclared shadow key isAdmin: true.'
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Update',
    collection: 'actionItems',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Update attempts to add an unallowlisted field alongside status.'
  },
  {
    id: 4,
    name: 'Owner Reassignment on Update',
    collection: 'meetings',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Owner attempts to transfer ownerId after creation.'
  },
  {
    id: 5,
    name: 'Document ID Poisoning',
    collection: 'meetings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Document ID exceeds 128 chars or contains disallowed characters.'
  },
  {
    id: 6,
    name: 'Oversized String Value Poisoning',
    collection: 'meetings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Title exceeds 160-character limit.'
  },
  {
    id: 7,
    name: 'Unbounded Attendees Array / Wrong Type',
    collection: 'meetings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Attendees contains >20 items or non-string first element.'
  },
  {
    id: 8,
    name: 'Invalid Enum Value',
    collection: 'meetings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Status or meetingType outside declared allowlist.'
  },
  {
    id: 9,
    name: 'Terminal Cancelled State Mutation',
    collection: 'meetings',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Attempt to edit a meeting after status reached Cancelled.'
  },
  {
    id: 10,
    name: 'Orphaned or Cross-Tenant Decision',
    collection: 'decisions',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Decision references missing meetingId or meeting owned by another user.'
  },
  {
    id: 11,
    name: 'Client Timestamp Forgery',
    collection: 'actionItems',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'createdAt or updatedAt does not match request.time.'
  },
  {
    id: 12,
    name: 'Cross-Tenant List Scraping & Unverified Email',
    collection: 'meetings',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Query without ownerId == request.auth.uid filter or unverified email write.'
  }
];
