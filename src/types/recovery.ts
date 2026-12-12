// Shared types for the Community Recovery boards. These mirror the SQL
// migration in supabase/migrations/sudarshan_recovery_boards.sql.

export type MissingReportType = "missing" | "found";
export type MissingStatus = "open" | "reunited" | "archived";

export type MissingPersonRecord = {
  id: string;
  report_type: MissingReportType;
  person_name: string;
  age: number | null;
  gender: string | null;
  last_seen_location: string;
  lat: number | null;
  lng: number | null;
  description: string | null;
  photo_url: string | null;
  contact_phone: string | null;
  status: MissingStatus;
  created_at: string;
};

export type MissingPersonInsert = {
  id?: string;
  report_type: MissingReportType;
  person_name: string;
  age: number | null;
  gender: string | null;
  last_seen_location: string;
  lat: number | null;
  lng: number | null;
  description: string | null;
  photo_url: string | null;
  contact_phone: string | null;
  status?: MissingStatus;
  created_at?: string;
};

export type HazardType =
  | "road_block"
  | "fallen_wire"
  | "flooded_road"
  | "tree_down";
export type HazardSeverity = "medium" | "high" | "critical";
export type HazardStatus = "active" | "cleared";

export type HazardReportRecord = {
  id: string;
  hazard_type: HazardType;
  severity: HazardSeverity;
  location_label: string;
  lat: number | null;
  lng: number | null;
  notes: string | null;
  photo_url: string | null;
  status: HazardStatus;
  created_at: string;
};

export type HazardReportInsert = {
  id?: string;
  hazard_type: HazardType;
  severity: HazardSeverity;
  location_label: string;
  lat: number | null;
  lng: number | null;
  notes: string | null;
  photo_url: string | null;
  status?: HazardStatus;
  created_at?: string;
};

export type ReliefCategory = "food" | "water" | "medicine" | "shelter";
export type ReliefUrgency = "normal" | "high" | "critical";
export type ReliefStatus = "needed" | "dispatched" | "fulfilled";

export type ReliefRequestRecord = {
  id: string;
  category: ReliefCategory;
  urgency: ReliefUrgency;
  household_count: number;
  location_label: string;
  lat: number | null;
  lng: number | null;
  details: string | null;
  contact_phone: string | null;
  status: ReliefStatus;
  created_at: string;
};

export type ReliefRequestInsert = {
  id?: string;
  category: ReliefCategory;
  urgency: ReliefUrgency;
  household_count: number;
  location_label: string;
  lat: number | null;
  lng: number | null;
  details: string | null;
  contact_phone: string | null;
  status?: ReliefStatus;
  created_at?: string;
};

export type RecoveryTable =
  | "missing_persons"
  | "hazard_reports"
  | "relief_requests";

export type RecoveryRecord =
  | MissingPersonRecord
  | HazardReportRecord
  | ReliefRequestRecord;

export type RecoveryInsert =
  | MissingPersonInsert
  | HazardReportInsert
  | ReliefRequestInsert;

export type RecoveryRowStatus =
  | MissingStatus
  | HazardStatus
  | ReliefStatus;

export interface OutboxPayloadMap {
  missing_persons: MissingPersonInsert;
  hazard_reports: HazardReportInsert;
  relief_requests: ReliefRequestInsert;
  im_safe: { phones: string[]; message: string };
  missing_persons_status: { id: string; status: MissingStatus };
  hazard_reports_status: { id: string; status: HazardStatus };
  relief_requests_status: { id: string; status: ReliefStatus };
}

export type OutboxType = keyof OutboxPayloadMap;

export type OutboxItem = {
  [K in OutboxType]: {
    id: string;
    type: K;
    payload: OutboxPayloadMap[K];
    createdAt: number;
    attempts: number;
    lastError?: string;
  };
}[OutboxType];

export interface MedicineRecord {
  id: string;
  name: string;
  dosage: string;
  quantity: string;
  expiryDate: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type MedicineInput = Omit<
  MedicineRecord,
  "id" | "createdAt" | "updatedAt"
>;

export type EmergencyContactRecord = {
  id: string;
  user_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  relationship: string | null;
  created_at: string;
  updated_at: string;
};

export type EmergencyContactInsert = {
  id?: string;
  user_id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  relationship?: string | null;
  created_at?: string;
  updated_at?: string;
};

export interface RecoveryDatabase {
  public: {
    Tables: {
      missing_persons: {
        Row: MissingPersonRecord;
        Insert: MissingPersonInsert;
        Update: Partial<MissingPersonInsert>;
        Relationships: [];
      };
      hazard_reports: {
        Row: HazardReportRecord;
        Insert: HazardReportInsert;
        Update: Partial<HazardReportInsert>;
        Relationships: [];
      };
      relief_requests: {
        Row: ReliefRequestRecord;
        Insert: ReliefRequestInsert;
        Update: Partial<ReliefRequestInsert>;
        Relationships: [];
      };
      emergency_contacts: {
        Row: EmergencyContactRecord;
        Insert: EmergencyContactInsert;
        Update: Partial<EmergencyContactInsert>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export const MISSING_STATUS_LABELS: Record<
  MissingStatus,
  { en: string }
> = {
  open: { en: "Open" },
  reunited: { en: "Reunited" },
  archived: { en: "Archived" },
};

export const HAZARD_TYPE_LABELS: Record<
  HazardType,
  { en: string }
> = {
  road_block: { en: "Road Block" },
  fallen_wire: { en: "Fallen Live Wire" },
  flooded_road: { en: "Flooded Road" },
  tree_down: { en: "Fallen Tree" },
};

export const HAZARD_SEVERITY_LABELS: Record<
  HazardSeverity,
  { en: string }
> = {
  medium: { en: "Medium" },
  high: { en: "High" },
  critical: { en: "Critical" },
};

export const RELIEF_CATEGORY_LABELS: Record<
  ReliefCategory,
  { en: string }
> = {
  food: { en: "Food" },
  water: { en: "Water" },
  medicine: { en: "Medicine" },
  shelter: { en: "Shelter" },
};

export const RELIEF_URGENCY_LABELS: Record<
  ReliefUrgency,
  { en: string }
> = {
  normal: { en: "Normal" },
  high: { en: "High" },
  critical: { en: "Critical" },
};

export const RELIEF_STATUS_LABELS: Record<
  ReliefStatus,
  { en: string }
> = {
  needed: { en: "Needed" },
  dispatched: { en: "Dispatched" },
  fulfilled: { en: "Fulfilled" },
};
