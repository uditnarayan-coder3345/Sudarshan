import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Cloud, CloudOff, Loader2, UserPlus, Trash2, Users } from 'lucide-react';
import { EmergencyContact } from '@/types/emergency';
import { createContactId, readEmergencyContacts, writeEmergencyContacts } from '@/utils/contacts';
import {
  deleteEmergencyContact,
  EMERGENCY_CONTACTS_UPDATED_EVENT,
  syncEmergencyContacts,
  upsertEmergencyContact,
} from '@/services/emergencyContactsService';
import { toast } from 'sonner';

interface EmergencyContactsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const EmergencyContactsDialog: React.FC<EmergencyContactsDialogProps> = ({
  open,
  onOpenChange,
}) => {
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [newContact, setNewContact] = useState({
    name: '',
    email: '',
    phone: '',
    relationship: '',
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    setContacts(readEmergencyContacts());
    setSyncing(true);
    setSyncNote(null);

    void syncEmergencyContacts()
      .then((result) => {
        if (cancelled) return;
        setContacts(result.contacts);
        setSynced(result.synced);
        setSyncNote(result.reason ?? null);
      })
      .catch((error) => {
        if (cancelled) return;
        setSynced(false);
        setSyncNote(
          error instanceof Error ? error.message : 'Contact sync failed.',
        );
      })
      .finally(() => {
        if (!cancelled) setSyncing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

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

  const saveContacts = (updatedContacts: EmergencyContact[]) => {
    writeEmergencyContacts(updatedContacts);
    setContacts(updatedContacts);
  };

  const generateId = createContactId;

  const addContact = () => {
    const emailValid = /.+@.+\..+/.test(newContact.email);
    const phoneValid = !newContact.phone || /^\+?[\d\s()-]{6,20}$/.test(newContact.phone.trim());
    if (!newContact.name || (!newContact.email && !newContact.phone) || (newContact.email && !emailValid) || !phoneValid) {
      toast.error('Please enter a name and at least one valid email or phone number');
      return;
    }

    const contact: EmergencyContact = {
      id: generateId(),
      ...newContact,
    };

    const updated = [...contacts, contact];
    saveContacts(updated);
    setNewContact({ name: '', email: '', phone: '', relationship: '' });
    toast.success(`${contact.name} added to emergency contacts`);
    void upsertEmergencyContact(contact).then((result) => {
      setSynced(result.synced);
      setSyncNote(result.reason ?? null);
      if (!result.synced) {
        toast.warning('Saved on this device — cloud sync pending', {
          description: result.reason,
        });
      }
    });
  };

  const removeContact = (id: string) => {
    const updated = contacts.filter(c => c.id !== id);
    saveContacts(updated);
    toast.success('Contact removed');
    void deleteEmergencyContact(id).then((result) => {
      setSynced(result.synced);
      setSyncNote(result.reason ?? null);
      if (!result.synced) {
        toast.warning('Removal saved locally — cloud sync pending', {
          description: result.reason,
        });
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} modal={false}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg max-h-[85vh] overflow-y-auto mx-auto z-[9600]" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Emergency Contacts
          </DialogTitle>
          <DialogDescription>
            Add trusted contacts who receive your location and status. Contacts
            sync privately to your anonymous Supabase session and stay available
            offline.
          </DialogDescription>
          <div className="mt-1 flex items-start gap-1.5 text-[11px] text-muted-foreground">
            {syncing ? (
              <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : synced ? (
              <Cloud className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <CloudOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <span>
              {syncing
                ? 'Syncing contacts…'
                : synced
                  ? 'Synced with Supabase'
                  : syncNote ?? 'Saved on this device'}
            </span>
          </div>
        </DialogHeader>

        <div className="space-y-3 md:space-y-6">
          {/* Add New Contact Form */}
          <div className="border rounded-lg p-3 md:p-4 space-y-3 md:space-y-4">
            <h3 className="font-semibold flex items-center gap-2">
              <UserPlus className="h-4 w-4" />
              Add New Contact
            </h3>
            
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={newContact.name}
                  onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
                  placeholder="Enter contact's full name"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={newContact.email}
                  onChange={(e) => setNewContact({ ...newContact, email: e.target.value })}
                  placeholder="contact@example.com"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="phone">Phone / AWS SMS</Label>
                <Input
                  id="phone"
                  type="tel"
                  value={newContact.phone}
                  onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                  placeholder="+91 9876543210"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="relationship">Relationship (Optional)</Label>
                <Input
                  id="relationship"
                  value={newContact.relationship}
                  onChange={(e) => setNewContact({ ...newContact, relationship: e.target.value })}
                  placeholder="e.g., Father, Mother, Spouse, Friend"
                />
              </div>
            </div>
            
            <Button onClick={addContact} className="w-full">
              <UserPlus className="h-4 w-4 mr-2" />
              Add Contact
            </Button>
          </div>

          {/* Contacts List */}
          <div className="space-y-2">
            <h3 className="font-semibold">
              Your Emergency Contacts ({contacts.length})
            </h3>
            
            <ScrollArea className="h-[180px] md:h-[300px] rounded-lg border p-3 md:p-4">
              {contacts.length === 0 ? (
                <div className="text-center text-muted-foreground py-4 md:py-8">
                  <Users className="h-8 w-8 md:h-12 md:w-12 mx-auto mb-2 opacity-50" />
                  <p>No emergency contacts added yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {contacts.map((contact) => (
                    <div
                      key={contact.id}
                      className="flex items-start justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                    >
                      <div className="flex-1">
                        <div className="font-semibold">{contact.name}</div>
                        <div className="text-sm text-muted-foreground">{contact.email}</div>
                        {contact.phone && (
                          <div className="text-sm text-muted-foreground">{contact.phone}</div>
                        )}
                        {contact.relationship && (
                          <div className="text-xs text-muted-foreground mt-1">
                            {contact.relationship}
                          </div>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => removeContact(contact.id)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EmergencyContactsDialog;
