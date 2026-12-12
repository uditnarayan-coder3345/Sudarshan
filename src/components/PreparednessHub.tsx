import React, { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Backpack,
  HeartPulse,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';
import type { EmergencyContact } from '@/types/emergency';
import { readEmergencyContacts, writeEmergencyContacts, createContactId } from '@/utils/contacts';
import {
  deleteEmergencyContact,
  EMERGENCY_CONTACTS_UPDATED_EVENT,
  syncEmergencyContacts,
  upsertEmergencyContact,
} from '@/services/emergencyContactsService';

type PlanId = 'flood' | 'cyclone' | 'heatwave' | 'wildfire';

interface PrepItem {
  id: string;
  text: string;
}

interface PrepPlan {
  id: PlanId;
  label: string;
  emoji: string;
  summary: string;
  items: PrepItem[];
}

const CHECKS_KEY = 'predictaid-prep-checks-v1';
const GOBAG_KEY = 'predictaid-prep-gobag-v1';
const PROFILE_KEY = 'predictaid-prep-profile-v1';

interface MedicalProfile {
  bloodGroup: string;
  allergies: string;
  medication: string;
}

const PLANS: PrepPlan[] = [
  {
    id: 'flood',
    label: 'Flood',
    emoji: '🌊',
    summary: 'Know where the water goes and how you leave before it arrives.',
    items: [
      { id: 'fl-1', text: 'Find the two fastest routes to higher ground' },
      { id: 'fl-2', text: 'Store passports and deeds in a waterproof pouch' },
      { id: 'fl-3', text: 'Move valuables and electricals above expected flood level' },
      { id: 'fl-4', text: 'Learn how to isolate the mains power before water reaches it' },
      { id: 'fl-5', text: 'Agree a family meeting point outside the flood zone' },
    ],
  },
  {
    id: 'cyclone',
    label: 'Cyclone',
    emoji: '🌀',
    summary: 'Prepare the building and a safe room for wind and storm surge.',
    items: [
      { id: 'cy-1', text: 'Trim branches that could hit windows or power lines' },
      { id: 'cy-2', text: 'Fit storm shutters or pre-cut plywood for every window' },
      { id: 'cy-3', text: 'Clear balconies of loose furniture and pots' },
      { id: 'cy-4', text: 'Pick an interior room away from windows as your safe room' },
      { id: 'cy-5', text: 'Charge power banks and fill water containers before landfall' },
    ],
  },
  {
    id: 'heatwave',
    label: 'Heatwave',
    emoji: '☀️',
    summary: 'Keep the household cool, hydrated and aware of the warning levels.',
    items: [
      { id: 'hw-1', text: 'Keep at least 4 litres of drinking water per person' },
      { id: 'hw-2', text: 'Identify the coolest room and shade the sunny windows' },
      { id: 'hw-3', text: 'Stock oral rehydration salts and a thermometer' },
      { id: 'hw-4', text: 'Note the signs of heatstroke for every family member' },
      { id: 'hw-5', text: 'Plan check-in calls for elderly neighbours during a heat alert' },
    ],
  },
  {
    id: 'wildfire',
    label: 'Wildfire',
    emoji: '🔥',
    summary: 'Create defensible space and a fast evacuation plan.',
    items: [
      { id: 'wf-1', text: 'Clear dry vegetation within 10 metres of the house' },
      { id: 'wf-2', text: 'Keep gutters and the roof free of leaves' },
      { id: 'wf-3', text: 'Pack documents and medicines in a grab-and-go bag' },
      { id: 'wf-4', text: 'Agree who collects children and pets if you must leave fast' },
      { id: 'wf-5', text: 'Know two exit roads out of your area' },
    ],
  },
];

const GO_BAG_ITEMS: PrepItem[] = [
  { id: 'gb-water', text: 'Water — 3 litres per person per day' },
  { id: 'gb-food', text: 'Non-perishable food for 72 hours' },
  { id: 'gb-firstaid', text: 'First-aid kit and personal medicines' },
  { id: 'gb-torch', text: 'Torch, spare batteries and a whistle' },
  { id: 'gb-radio', text: 'Battery or hand-crank radio' },
  { id: 'gb-power', text: 'Charged power bank and cables' },
  { id: 'gb-docs', text: 'Copies of ID, insurance and emergency numbers' },
  { id: 'gb-cash', text: 'Cash in small notes' },
  { id: 'gb-blanket', text: 'Blanket or thermal sheet' },
  { id: 'gb-mask', text: 'N95 masks and hand sanitiser' },
];

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const readJsonArray = <T,>(key: string, isItem: (value: unknown) => value is T): T[] => {
  const parsed = readJson<unknown>(key, []);
  return Array.isArray(parsed) ? parsed.filter(isItem) : [];
};

const readJsonRecord = <T,>(key: string, isValue: (value: unknown) => value is T): Record<string, T> => {
  const parsed = readJson<unknown>(key, {});
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return Object.fromEntries(
    Object.entries(parsed as Record<string, unknown>).filter(
      (entry): entry is [string, T] => Array.isArray(entry[1]) && isValue(entry[1]),
    ),
  );
};

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

const writeJson = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage may be full or blocked; the UI still works for this session
  }
};

const EMPTY_PROFILE: MedicalProfile = { bloodGroup: '', allergies: '', medication: '' };

const readProfile = (): MedicalProfile => {
  const parsed = readJson<unknown>(PROFILE_KEY, null);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return EMPTY_PROFILE;
  const record = parsed as Record<string, unknown>;
  const field = (key: keyof MedicalProfile) =>
    typeof record[key] === 'string' ? (record[key] as string) : '';
  return {
    bloodGroup: field('bloodGroup'),
    allergies: field('allergies'),
    medication: field('medication'),
  };
};

const PreparednessHub: React.FC = () => {
  const [activePlan, setActivePlan] = useState<PlanId>('flood');
  const [checked, setChecked] = useState<Record<string, string[]>>(() =>
    readJsonRecord(CHECKS_KEY, isStringArray),
  );
  const [goBag, setGoBag] = useState<string[]>(() => readJsonArray(GOBAG_KEY, (v): v is string => typeof v === 'string'));
  const [contacts, setContacts] = useState<EmergencyContact[]>(readEmergencyContacts);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [profile, setProfile] = useState<MedicalProfile>(readProfile);

  useEffect(() => writeJson(CHECKS_KEY, checked), [checked]);
  useEffect(() => writeJson(GOBAG_KEY, goBag), [goBag]);
  useEffect(() => writeEmergencyContacts(contacts), [contacts]);
  useEffect(() => writeJson(PROFILE_KEY, profile), [profile]);

  useEffect(() => {
    let cancelled = false;
    void syncEmergencyContacts().then((result) => {
      if (!cancelled) setContacts(result.contacts);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleUpdated = (event: Event) => {
      const detail = (event as CustomEvent<EmergencyContact[]>).detail;
      if (Array.isArray(detail)) setContacts(detail);
    };
    window.addEventListener(
      EMERGENCY_CONTACTS_UPDATED_EVENT,
      handleUpdated,
    );
    return () => {
      window.removeEventListener(
        EMERGENCY_CONTACTS_UPDATED_EVENT,
        handleUpdated,
      );
    };
  }, []);

  const plan = PLANS.find((p) => p.id === activePlan) ?? PLANS[0];
  const doneFor = useMemo(
    () => new Set(checked[plan.id] ?? []),
    [checked, plan.id],
  );

  const totalItems = PLANS.reduce((sum, p) => sum + p.items.length, 0);
  const doneItems = PLANS.reduce(
    (sum, p) => sum + (checked[p.id] ?? []).filter((id) => p.items.some((i) => i.id === id)).length,
    0,
  );
  const readiness = totalItems ? Math.round((doneItems / totalItems) * 100) : 0;
  const planProgress = plan.items.length
    ? Math.round((plan.items.filter((i) => doneFor.has(i.id)).length / plan.items.length) * 100)
    : 0;

  const toggleItem = (planId: PlanId, itemId: string) => {
    setChecked((prev) => {
      const current = prev[planId] ?? [];
      const next = current.includes(itemId)
        ? current.filter((id) => id !== itemId)
        : [...current, itemId];
      return { ...prev, [planId]: next };
    });
  };

  const toggleGoBag = (itemId: string) => {
    setGoBag((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId],
    );
  };

  const addContact = (event: React.FormEvent) => {
    event.preventDefault();
    const name = contactName.trim();
    const phone = contactPhone.trim();
    if (!name || !phone) {
      toast.error('Add both a name and a phone number');
      return;
    }
    const contact: EmergencyContact = {
      id: createContactId(),
      name,
      phone,
      email: '',
    };
    setContacts((prev) => [...prev, contact]);
    setContactName('');
    setContactPhone('');
    toast.success(`${name} added to your emergency contacts`);
    void upsertEmergencyContact(contact).then((result) => {
      if (!result.synced) {
        toast.warning('Contact saved on this device; cloud sync pending', {
          description: result.reason,
        });
      }
    });
  };

  const removeContact = (id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
    void deleteEmergencyContact(id).then((result) => {
      if (!result.synced) {
        toast.warning('Removal saved locally; cloud sync pending', {
          description: result.reason,
        });
      }
    });
  };

  const resetChecklists = () => {
    setChecked({});
    setGoBag([]);
    toast.success('Checklists reset');
  };

  const readinessLabel = useMemo(() => {
    if (readiness >= 80) return 'Well prepared';
    if (readiness >= 40) return 'Getting there';
    return 'Needs attention';
  }, [readiness]);

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <Card className="p-4 md:p-6 border-border/40 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-foreground">Preparedness Hub</h1>
              <p className="text-sm text-foreground/70">
                Tick off what your household has ready before a disaster strikes.
              </p>
            </div>
          </div>
          <Badge variant="outline" className="gap-1.5 border-border/60 bg-muted/40 text-foreground">
            <span
              className={`h-2 w-2 rounded-full ${
                readiness >= 80
                  ? 'bg-emerald-500'
                  : readiness >= 40
                    ? 'bg-amber-500'
                    : 'bg-destructive'
              }`}
            />
            {readinessLabel} · {readiness}%
          </Badge>
        </div>
        <div className="mt-4 space-y-1.5">
          <Progress
            value={readiness}
            className="h-2"
            aria-label={`Overall preparedness: ${readiness}%`}
          />
          <p className="text-xs text-foreground/70">
            {doneItems} of {totalItems} readiness tasks complete across all hazards
          </p>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 p-4 md:p-5 border-border/40 bg-card">
          <div className="flex flex-wrap gap-2 mb-4">
            {PLANS.map((p) => (
              <button
                key={p.id}
                onClick={() => setActivePlan(p.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  p.id === activePlan
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-muted/40 text-foreground/70 border-border/40 hover:border-primary/40'
                }`}
              >
                <span className="mr-1">{p.emoji}</span>
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-start justify-between gap-3 mb-3">
            <p className="text-sm text-foreground/70">{plan.summary}</p>
            <span className="text-xs font-bold text-primary whitespace-nowrap">{planProgress}%</span>
          </div>
          <Progress
            value={planProgress}
            className="h-1.5 mb-4"
            aria-label={`${plan.label} checklist: ${planProgress}%`}
          />

          <ul className="space-y-1">
            {plan.items.map((item) => {
              const isDone = doneFor.has(item.id);
              return (
                <li key={item.id}>
                  <label className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-muted/40 cursor-pointer transition-colors">
                    <Checkbox
                      checked={isDone}
                      onCheckedChange={() => toggleItem(plan.id, item.id)}
                      className="mt-0.5"
                    />
                    <span
                      className={`text-sm leading-snug ${
                        isDone ? 'line-through text-foreground/70' : 'text-foreground'
                      }`}
                    >
                      {item.text}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          <div className="flex justify-end mt-2">
            <Button variant="ghost" size="sm" onClick={resetChecklists} className="text-foreground/70">
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
              Reset all checklists
            </Button>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="p-4 md:p-5 border-border/40 bg-card">
            <div className="flex items-center gap-2 mb-3">
              <Backpack className="w-5 h-5 text-primary" />
              <h2 className="font-semibold text-foreground">Go-bag</h2>
              <Badge variant="secondary" className="ml-auto text-[10px]">
                {goBag.length}/{GO_BAG_ITEMS.length}
              </Badge>
            </div>
            <ul className="space-y-1">
              {GO_BAG_ITEMS.map((item) => {
                const packed = goBag.includes(item.id);
                return (
                  <li key={item.id}>
                    <label className="flex items-start gap-2.5 p-1.5 rounded-md hover:bg-muted/40 cursor-pointer">
                      <Checkbox
                        checked={packed}
                        onCheckedChange={() => toggleGoBag(item.id)}
                        className="mt-0.5"
                      />
                      <span
                        className={`text-xs leading-snug ${
                          packed ? 'line-through text-foreground/70' : 'text-foreground'
                        }`}
                      >
                        {item.text}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="p-4 md:p-5 border-border/40 bg-card">
            <div className="flex items-center gap-2 mb-3">
              <UserRound className="w-5 h-5 text-primary" />
              <h2 className="font-semibold text-foreground">Emergency contacts</h2>
            </div>

            <form onSubmit={addContact} className="space-y-2 mb-3">
              <Input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Name"
                className="h-9 text-sm"
              />
              <div className="flex gap-2">
                <Input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Phone number"
                  inputMode="tel"
                  className="h-9 text-sm"
                />
                <Button type="submit" size="sm" className="h-9 shrink-0" aria-label="Add contact">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </form>

            {contacts.length === 0 ? (
              <p className="text-xs text-foreground/70">
                Add family or neighbours you would call first. Stored on this device only.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {contacts.map((contact) => (
                  <li
                    key={contact.id}
                    className="flex items-center gap-2 p-2 rounded-lg bg-muted/30 border border-border/30"
                  >
                    <a
                      href={`tel:${(contact.phone ?? '').replace(/\s+/g, '')}`}
                      className="flex items-center gap-2 min-w-0 flex-1"
                    >
                      <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold truncate text-foreground">
                          {contact.name}
                        </span>
                        <span className="block text-[11px] text-foreground/70 truncate">
                          {contact.phone}
                        </span>
                      </span>
                    </a>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-foreground/70 hover:text-destructive"
                      onClick={() => removeContact(contact.id)}
                      aria-label={`Remove ${contact.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="lg:col-span-3 p-4 md:p-5 border-border/40 bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-5 h-5 text-primary" />
                <h2 className="font-semibold text-foreground">Emergency card</h2>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => window.print()}
                aria-label="Print or save the emergency card as PDF"
              >
                <Printer className="w-4 h-4" />
                Print / save PDF
              </Button>
            </div>
            <p className="text-xs text-foreground/70 mb-3">
              Fill in the medical details once, then print. The card works without power, signal or an account.
            </p>
            <div className="grid gap-2 sm:grid-cols-3 mb-4">
              <Input
                aria-label="Blood group"
                placeholder="Blood group (e.g. O+)"
                className="h-9 text-sm"
                value={profile.bloodGroup}
                onChange={(e) => setProfile((prev) => ({ ...prev, bloodGroup: e.target.value }))}
              />
              <Input
                aria-label="Allergies"
                placeholder="Allergies"
                className="h-9 text-sm"
                value={profile.allergies}
                onChange={(e) => setProfile((prev) => ({ ...prev, allergies: e.target.value }))}
              />
              <Input
                aria-label="Regular medication"
                placeholder="Regular medication"
                className="h-9 text-sm"
                value={profile.medication}
                onChange={(e) => setProfile((prev) => ({ ...prev, medication: e.target.value }))}
              />
            </div>

            <div className="emergency-card rounded-xl border-2 border-foreground/20 p-4 bg-background text-foreground">
              <div className="flex items-start justify-between gap-3 border-b border-foreground/15 pb-2 mb-2">
                <div>
                  <p className="text-xs uppercase tracking-wide text-foreground/70">In case of emergency</p>
                  <p className="text-lg font-bold">Household emergency card</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold tabular-nums">{readiness}%</p>
                  <p className="text-xs text-foreground/70">prepared</p>
                </div>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <div>
                  <dt className="text-xs text-foreground/70">Blood group</dt>
                  <dd className="font-semibold">{profile.bloodGroup || 'Not recorded'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-foreground/70">Go-bag</dt>
                  <dd className="font-semibold">
                    {goBag.length} of {GO_BAG_ITEMS.length} items packed
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-foreground/70">Allergies</dt>
                  <dd>{profile.allergies || 'None recorded'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-foreground/70">Medication</dt>
                  <dd>{profile.medication || 'None recorded'}</dd>
                </div>
              </dl>
              <div className="mt-3">
                <p className="text-xs uppercase tracking-wide text-foreground/70 mb-1">Call first</p>
                {contacts.length === 0 ? (
                  <p className="text-sm text-foreground/70">No contacts saved yet.</p>
                ) : (
                  <ul className="space-y-0.5 text-sm">
                    {contacts.slice(0, 4).map((contact) => (
                      <li key={contact.id} className="flex justify-between gap-3">
                        <span className="font-semibold">{contact.name}</span>
                        <span className="tabular-nums">{contact.phone}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="mt-3 text-xs text-foreground/70">
                Generated offline on this device — no account, no server.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default PreparednessHub;
