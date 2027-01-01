import type {
  BackupBundle,
  BusinessProfile,
  Client,
  Invoice,
  LineItem,
  ServiceItem,
  UserAccount,
} from '../types';
import { isValidUserAccount } from './auth';
import { addDaysISO, computeDueDate, formatInvoiceNumber, generateId, todayISO } from './invoiceMath';

const KEYS = {
  profile: 'deskbill_v1_profile',
  clients: 'deskbill_v1_clients',
  services: 'deskbill_v1_services',
  invoices: 'deskbill_v1_invoices',
  users: 'deskbill_v1_users',
} as const;

export const DEFAULT_PROFILE: BusinessProfile = {
  appBrandName: '',
  fullName: '',
  businessSubtitle: 'Independent Computer Services & IT Support',
  email: '',
  phone: '',
  address: '',
  website: '',
  taxId: '',
  paymentInstructions: 'Payment accepted by cash, check, Zelle, or bank transfer. Please include the invoice number on your payment.',
  defaultNotes: 'Thank you for your business.',
  defaultHourlyRate: 95,
  defaultTaxRate: 0,
  defaultTerms: 'net15',
  currency: 'USD',
  invoicePrefix: 'INV-',
  nextInvoiceNumber: 1001,
  quotePrefix: 'QT-',
  nextQuoteNumber: 1001,
  invoiceAccent: '#1d4ed8',
  logoDataUrl: '',
};

export const DEFAULT_SERVICES: ServiceItem[] = [
  {
    id: 'srv_diag',
    name: 'Hardware & System Diagnostics',
    description: 'Full inspection, thermal & drive health testing, and written recommendation.',
    unit: 'flat',
    rate: 75,
    taxable: false,
  },
  {
    id: 'srv_labor',
    name: 'On-Site / Remote Technical Support',
    description: 'General troubleshooting, software configuration, and computer repair labor.',
    unit: 'hr',
    rate: 95,
    taxable: false,
  },
  {
    id: 'srv_os',
    name: 'Operating System Reinstall & Setup',
    description: 'Clean OS installation, drivers, updates, and essential applications.',
    unit: 'flat',
    rate: 150,
    taxable: false,
  },
  {
    id: 'srv_malware',
    name: 'Malware & Virus Removal',
    description: 'Deep scan, threat removal, browser cleanup, and security hardening.',
    unit: 'flat',
    rate: 125,
    taxable: false,
  },
  {
    id: 'srv_backup',
    name: 'Data Backup & Migration',
    description: 'Transfer documents, photos, and settings to a new drive or computer.',
    unit: 'flat',
    rate: 110,
    taxable: false,
  },
  {
    id: 'srv_network',
    name: 'Wi-Fi & Home/Office Network Setup',
    description: 'Router configuration, mesh nodes, printer sharing, and speed testing.',
    unit: 'hr',
    rate: 95,
    taxable: false,
  },
  {
    id: 'srv_part',
    name: 'Replacement Hardware / Part',
    description: 'SSD, RAM, power supply, cable, or other supplied component.',
    unit: 'ea',
    rate: 0,
    taxable: true,
  },
];

function safeParse<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadProfile(): BusinessProfile {
  const stored = safeParse<Partial<BusinessProfile>>(KEYS.profile, {});
  return { ...DEFAULT_PROFILE, ...stored };
}

export function saveProfile(profile: BusinessProfile): void {
  try {
    window.localStorage.setItem(KEYS.profile, JSON.stringify(profile));
  } catch {
    // Storage quota full or unavailable
  }
}

export function loadClients(): Client[] {
  const stored = safeParse<Client[]>(KEYS.clients, []);
  return Array.isArray(stored) ? stored : [];
}

export function saveClients(clients: Client[]): void {
  try {
    window.localStorage.setItem(KEYS.clients, JSON.stringify(clients));
  } catch {
    // Ignore storage write failure
  }
}

export function loadServices(): ServiceItem[] {
  const raw = (() => {
    try {
      return window.localStorage.getItem(KEYS.services);
    } catch {
      return null;
    }
  })();
  if (raw === null) return DEFAULT_SERVICES;
  const stored = safeParse<ServiceItem[]>(KEYS.services, DEFAULT_SERVICES);
  return Array.isArray(stored) ? stored : DEFAULT_SERVICES;
}

export function saveServices(services: ServiceItem[]): void {
  try {
    window.localStorage.setItem(KEYS.services, JSON.stringify(services));
  } catch {
    // Ignore storage write failure
  }
}

export function loadInvoices(): Invoice[] {
  const stored = safeParse<Invoice[]>(KEYS.invoices, []);
  return Array.isArray(stored) ? stored : [];
}

export function saveInvoices(invoices: Invoice[]): void {
  try {
    window.localStorage.setItem(KEYS.invoices, JSON.stringify(invoices));
  } catch {
    // Ignore storage write failure
  }
}

export function loadUsers(): UserAccount[] {
  const stored = safeParse<unknown[]>(KEYS.users, []);
  if (!Array.isArray(stored)) return [];
  return stored.filter(isValidUserAccount);
}

export function saveUsers(users: UserAccount[]): void {
  try {
    window.localStorage.setItem(KEYS.users, JSON.stringify(users));
  } catch {
    // Ignore storage write failure
  }
}

export function createBlankLineItem(defaultRate = 95): LineItem {
  return {
    id: generateId('li'),
    description: '',
    details: '',
    unit: 'hr',
    quantity: 1,
    rate: defaultRate,
    taxable: false,
  };
}

export function createBlankInvoice(profile: BusinessProfile, client?: Client): Invoice {
  const issueDate = todayISO();
  const terms = profile.defaultTerms || 'net15';
  return {
    id: generateId('inv'),
    invoiceNumber: formatInvoiceNumber(profile.invoicePrefix, profile.nextInvoiceNumber),
    status: 'draft',
    issueDate,
    dueDate: computeDueDate(issueDate, terms, issueDate),
    paidDate: '',
    paymentTerms: terms,
    reference: '',
    clientId: client?.id || '',
    clientName: client?.name || '',
    clientCompany: client?.company || '',
    clientEmail: client?.email || '',
    clientPhone: client?.phone || '',
    clientAddress: client?.address || '',
    items: [createBlankLineItem(profile.defaultHourlyRate)],
    taxEnabled: profile.defaultTaxRate > 0,
    taxRate: profile.defaultTaxRate,
    discountType: 'fixed',
    discountValue: 0,
    amountPaid: 0,
    notes: profile.defaultNotes,
    paymentInstructions: profile.paymentInstructions,
    updatedAt: new Date().toISOString(),
  };
}

export function createBlankQuote(profile: BusinessProfile, client?: Client): Invoice {
  const issueDate = todayISO();
  return {
    id: generateId('qt'),
    documentType: 'quote',
    invoiceNumber: formatInvoiceNumber(profile.quotePrefix || 'QT-', profile.nextQuoteNumber || 1001),
    status: 'draft',
    quoteStatus: 'draft',
    issueDate,
    dueDate: addDaysISO(issueDate, 30),
    paidDate: '',
    paymentTerms: 'custom',
    reference: '',
    clientId: client?.id || '',
    clientName: client?.name || '',
    clientCompany: client?.company || '',
    clientEmail: client?.email || '',
    clientPhone: client?.phone || '',
    clientAddress: client?.address || '',
    items: [createBlankLineItem(profile.defaultHourlyRate)],
    taxEnabled: profile.defaultTaxRate > 0,
    taxRate: profile.defaultTaxRate,
    discountType: 'fixed',
    discountValue: 0,
    amountPaid: 0,
    notes: 'Estimate valid for 30 days. Final total reflects approved parts and labor.',
    paymentInstructions: profile.paymentInstructions,
    updatedAt: new Date().toISOString(),
  };
}

export function convertQuoteToInvoice(quote: Invoice, profile: BusinessProfile): Invoice {
  const issueDate = todayISO();
  const terms = profile.defaultTerms || 'net15';
  return {
    id: generateId('inv'),
    documentType: 'invoice',
    invoiceNumber: formatInvoiceNumber(profile.invoicePrefix || 'INV-', profile.nextInvoiceNumber || 1001),
    status: 'draft',
    sourceQuoteNumber: quote.invoiceNumber,
    issueDate,
    dueDate: computeDueDate(issueDate, terms, issueDate),
    paidDate: '',
    paymentTerms: terms,
    reference: quote.reference,
    clientId: quote.clientId,
    clientName: quote.clientName,
    clientCompany: quote.clientCompany,
    clientEmail: quote.clientEmail,
    clientPhone: quote.clientPhone,
    clientAddress: quote.clientAddress,
    items: quote.items.map((item) => ({ ...item, id: generateId('li') })),
    taxEnabled: quote.taxEnabled,
    taxRate: quote.taxRate,
    discountType: quote.discountType,
    discountValue: quote.discountValue,
    amountPaid: 0,
    notes: profile.defaultNotes || quote.notes,
    paymentInstructions: profile.paymentInstructions || quote.paymentInstructions,
    updatedAt: new Date().toISOString(),
  };
}

export function createExampleInvoice(profile: BusinessProfile): Invoice {
  const issueDate = todayISO();
  return {
    id: generateId('inv'),
    invoiceNumber: formatInvoiceNumber(profile.invoicePrefix, profile.nextInvoiceNumber),
    status: 'sent',
    issueDate,
    dueDate: addDaysISO(issueDate, 15),
    paidDate: '',
    paymentTerms: 'net15',
    reference: 'Workstation Upgrade',
    clientId: '',
    clientName: 'Jordan Ellis',
    clientCompany: 'Ellis Accounting',
    clientEmail: 'jordan@example.com',
    clientPhone: '(555) 014-8820',
    clientAddress: '412 Oak Street, Suite 2B\nPortland, OR 97205',
    items: [
      {
        id: generateId('li'),
        description: 'SSD Upgrade & Data Migration',
        details: 'Cloned existing NVMe drive to 1TB SSD, verified backups, updated BIOS and drivers.',
        unit: 'flat',
        quantity: 1,
        rate: 160,
        taxable: false,
      },
      {
        id: generateId('li'),
        description: '1TB NVMe Solid State Drive',
        details: 'Supplied replacement internal storage drive.',
        unit: 'ea',
        quantity: 1,
        rate: 89.99,
        taxable: true,
      },
      {
        id: generateId('li'),
        description: 'On-Site Network & Printer Setup',
        details: 'Reconnected office Wi-Fi printer and tested shared accounting folder.',
        unit: 'hr',
        quantity: 1.5,
        rate: profile.defaultHourlyRate || 95,
        taxable: false,
      },
    ],
    taxEnabled: true,
    taxRate: profile.defaultTaxRate > 0 ? profile.defaultTaxRate : 8,
    discountType: 'fixed',
    discountValue: 0,
    amountPaid: 0,
    notes: profile.defaultNotes || 'Thank you for your business.',
    paymentInstructions: profile.paymentInstructions,
    updatedAt: new Date().toISOString(),
  };
}

export function buildBackupBundle(
  profile: BusinessProfile,
  clients: Client[],
  services: ServiceItem[],
  invoices: Invoice[],
  users: UserAccount[] = []
): BackupBundle {
  return {
    app: 'DeskBill',
    version: 1,
    exportedAt: new Date().toISOString(),
    profile,
    clients,
    services,
    invoices,
    users,
  };
}

export function parseBackupBundle(raw: string): BackupBundle {
  const parsed = JSON.parse(raw) as Partial<BackupBundle>;
  if (!parsed || typeof parsed !== 'object' || parsed.app !== 'DeskBill') {
    throw new Error('Selected file is not a valid DeskBill backup.');
  }
  const safeUsers = Array.isArray(parsed.users)
    ? parsed.users.filter(isValidUserAccount)
    : undefined;
  return {
    app: 'DeskBill',
    version: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    profile: { ...DEFAULT_PROFILE, ...(parsed.profile || {}) },
    clients: Array.isArray(parsed.clients) ? parsed.clients : [],
    services: Array.isArray(parsed.services) ? parsed.services : DEFAULT_SERVICES,
    invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
    users: safeUsers,
  };
}

export function clearAllLocalData(): void {
  Object.values(KEYS).forEach((key) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore removal error
    }
  });
}
