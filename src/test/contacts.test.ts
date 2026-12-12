import { beforeEach, describe, expect, it } from 'vitest';
import {
  createContactId,
  readEmergencyContacts,
  writeEmergencyContacts,
} from '@/utils/contacts';

describe('emergency contacts store', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('round-trips contacts through the shared key', () => {
    writeEmergencyContacts([
      { id: 'c1', name: 'Asha', email: 'asha@example.com', phone: '+919876543210' },
    ]);

    const contacts = readEmergencyContacts();
    expect(contacts).toHaveLength(1);
    expect(contacts[0].name).toBe('Asha');
    expect(contacts[0].email).toBe('asha@example.com');
  });

  it('migrates contacts saved by the old Preparedness Hub key', () => {
    window.localStorage.setItem(
      'predictaid-prep-contacts-v1',
      JSON.stringify([{ id: 'c1', name: 'Ravi', phone: '+919812345678', relation: 'Father' }]),
    );

    const contacts = readEmergencyContacts();
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({
      id: 'c1',
      name: 'Ravi',
      phone: '+919812345678',
      email: '',
      relationship: 'Father',
    });
    expect(
      JSON.parse(window.localStorage.getItem('emergencyContacts') ?? 'null'),
    ).toHaveLength(1);
  });

  it('returns an empty list for corrupt storage instead of throwing', () => {
    window.localStorage.setItem('emergencyContacts', 'not json');
    expect(readEmergencyContacts()).toEqual([]);
  });

  it('generates a non-empty id', () => {
    expect(createContactId().length).toBeGreaterThan(0);
  });
});
