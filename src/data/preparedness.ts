export interface PreparednessItem {
  id: string;
  en: string;
  critical?: boolean;
}

export interface GoBagCategory {
  id: string;
  en: string;
  emoji: string;
  items: PreparednessItem[];
}

export const GO_BAG_CATEGORIES: GoBagCategory[] = [
  {
    id: "documents",
    en: "Documents",
    emoji: "📄",
    items: [
      {
        id: "doc-id",
        en: "Waterproof copies of Aadhaar, ration card and insurance",
      },
      {
        id: "doc-land",
        en: "Land, house and crop records",
      },
      {
        id: "doc-contacts",
        en: "Printed family and emergency contact card",
      },
      {
        id: "doc-medical",
        en: "Prescriptions and medical records",
      },
    ],
  },
  {
    id: "water-food",
    en: "Water & Food",
    emoji: "💧",
    items: [
      {
        id: "wf-water",
        en: "3 litres of drinking water per person per day",
      },
      {
        id: "wf-food",
        en: "72 hours of non-perishable food",
      },
      {
        id: "wf-infant",
        en: "Infant formula, food and clean bottles",
      },
      {
        id: "wf-opener",
        en: "Manual can opener and utensils",
      },
    ],
  },
  {
    id: "first-aid",
    en: "First Aid",
    emoji: "🩹",
    items: [
      {
        id: "fa-kit",
        en: "First-aid kit with bandages and antiseptic",
      },
      {
        id: "fa-medicines",
        en: "7 days of personal prescription medicines",
      },
      {
        id: "fa-ors",
        en: "Oral rehydration salts and water-purification tablets",
      },
      {
        id: "fa-gloves",
        en: "Disposable gloves, masks and a thermometer",
      },
    ],
  },
  {
    id: "tools-power",
    en: "Tools & Power",
    emoji: "🔦",
    items: [
      {
        id: "tp-torch",
        en: "Torch, spare batteries and a whistle",
      },
      {
        id: "tp-power",
        en: "Charged power bank and charging cables",
      },
      {
        id: "tp-radio",
        en: "Battery or hand-crank radio",
      },
      {
        id: "tp-tools",
        en: "Multi-tool, rope and waterproof matches",
      },
    ],
  },
  {
    id: "cash",
    en: "Cash",
    emoji: "💵",
    items: [
      {
        id: "cash-small",
        en: "Small notes and coins for three days",
      },
      {
        id: "cash-backup",
        en: "Backup debit card and photocopy of cards",
      },
      {
        id: "cash-receipts",
        en: "Emergency cash kept separately from documents",
      },
    ],
  },
];

export type LivelihoodProfile = "farmer" | "fisher" | "cattle";

export interface LivelihoodProfileData {
  id: LivelihoodProfile;
  en: string;
  summary: { en: string };
  items: PreparednessItem[];
}

export const LIVELIHOOD_PROFILES: LivelihoodProfileData[] = [
  {
    id: "farmer",
    en: "Farmer",
    summary: {
      en: "Protect pumps, inputs, stored seed and standing crops before water arrives.",
    },
    items: [
      {
        id: "farmer-pump",
        en: "Raise pump motors and electrical panels above the expected flood level",
        critical: true,
      },
      {
        id: "farmer-inputs",
        en: "Move fertiliser, pesticide and seed bags to a dry raised store",
      },
      {
        id: "farmer-drains",
        en: "Clear field drains and channels before heavy rain",
      },
      {
        id: "farmer-harvest",
        en: "Harvest mature crops early when a flood warning is issued",
        critical: true,
      },
      {
        id: "farmer-fodder",
        en: "Store dry fodder and keep livestock routes to high ground open",
      },
      {
        id: "farmer-insurance",
        en: "Photograph crop damage and note the crop insurance policy number",
      },
    ],
  },
  {
    id: "fisher",
    en: "Fisher",
    summary: {
      en: "Secure boats, engines and nets, and stay ashore when a sea warning is active.",
    },
    items: [
      {
        id: "fisher-boat",
        en: "Haul boats above the high-tide line and tie them down",
        critical: true,
      },
      {
        id: "fisher-engine",
        en: "Remove outboard engines and store them in a dry raised place",
      },
      {
        id: "fisher-nets",
        en: "Bring nets, tackle and floats indoors",
      },
      {
        id: "fisher-fuel",
        en: "Store fuel and oil away from living areas and floodwater",
      },
      {
        id: "fisher-warning",
        en: "Do not put to sea while a cyclone or high-wave warning is active",
        critical: true,
      },
      {
        id: "fisher-lifejacket",
        en: "Keep life jackets, rope and a torch in the boat shed",
      },
    ],
  },
  {
    id: "cattle",
    en: "Cattle & Livestock",
    summary: {
      en: "Untie animals before floodwater reaches them and move them to safe high ground.",
    },
    items: [
      {
        id: "cattle-untie",
        en: "Untie cattle before floodwater reaches the shed so they can escape",
        critical: true,
      },
      {
        id: "cattle-high-ground",
        en: "Move livestock to identified high ground with the herd",
        critical: true,
      },
      {
        id: "cattle-fodder",
        en: "Carry three days of dry fodder and drinking water",
      },
      {
        id: "cattle-shed",
        en: "Reinforce the shed roof and clear sharp debris from the yard",
      },
      {
        id: "cattle-id",
        en: "Keep ear tags, identification marks and a veterinary contact handy",
      },
    ],
  },
];
