export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue';

export type PaymentTerms = 'receipt' | 'net7' | 'net15' | 'net30' | 'net60' | 'custom';

export type BillingUnit = 'hr' | 'ea' | 'flat' | 'day';

export type DiscountType = 'fixed' | 'percent';

export type NavView = 'invoices' | 'editor' | 'clients' | 'services' | 'settings';

export type InvoiceAccent = '#1d4ed8' | '#0f172a' | '#0f766e' | '#4338ca' | '#b45309';

export interface BusinessProfile {
  fullName: string;
  businessSubtitle: string;
  email: string;
  phone: string;
  address: string;
  website: string;
  taxId: string;
  paymentInstructions: string;
  defaultNotes: string;
  defaultHourlyRate: number;
  defaultTaxRate: number;
  defaultTerms: PaymentTerms;
  currency: string;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  invoiceAccent: InvoiceAccent;
  logoDataUrl: string;
}

export interface Client {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  createdAt: string;
}

export interface ServiceItem {
  id: string;
  name: string;
  description: string;
  unit: BillingUnit;
  rate: number;
  taxable: boolean;
}

export interface LineItem {
  id: string;
  description: string;
  details: string;
  unit: BillingUnit;
  quantity: number;
  rate: number;
  taxable: boolean;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  paidDate: string;
  paymentTerms: PaymentTerms;
  reference: string;
  clientId: string;
  clientName: string;
  clientCompany: string;
  clientEmail: string;
  clientPhone: string;
  clientAddress: string;
  items: LineItem[];
  taxEnabled: boolean;
  taxRate: number;
  discountType: DiscountType;
  discountValue: number;
  amountPaid: number;
  notes: string;
  paymentInstructions: string;
  updatedAt: string;
}

export interface ComputedTotals {
  subtotal: number;
  discountAmount: number;
  taxableSubtotal: number;
  taxAmount: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
}

export interface BackupBundle {
  app: 'DeskBill';
  version: 1;
  exportedAt: string;
  profile: BusinessProfile;
  clients: Client[];
  services: ServiceItem[];
  invoices: Invoice[];
}
