
export enum EquipmentStatus {
  Available = 'آزاد',
  Rented = 'در اجاره',
  Maintenance = 'در دست تعمیر',
}

export enum RequestStatus {
  Pending = 'در انتظار بررسی',
  Approved = 'تأیید شده',
  Rejected = 'رد شده',
  Delivered = 'تحویل داده شده',
  Returned = 'برگشت داده شده',
  Cancelled = 'لغو شده',
}

export enum UserRole {
  Student = 'دانشجو',
  Admin = 'ادمین',
  Warehouse = 'انباردار',
  Tech = 'مسئول فنی',
  Guest = 'مهمان',
}

export type UnitStatus = 'آزاد' | 'در اجاره' | 'در دست تعمیر' | 'خارج از سرویس';

export interface EquipmentUnit {
  id: string;
  equipmentId: string;
  serialNumber: string;
  status: UnitStatus;
  notes: string;
}

export enum EquipmentType {
  Camera = 'دوربین',
  Microphone = 'میکروفن',
  Light = 'نور',
  Tripod = 'پایه',
  Cable = 'کابل',
  Recorder = 'رکوردر',
  Lens = 'لنز',
  Battery = 'باتری',
  Other = 'سایر',
}

export interface Equipment {
  id: string;
  assetNumber: string;
  name: string;
  type: EquipmentType;
  brand: string;
  model: string;
  description: string;
  imageUrl: string;
  status: EquipmentStatus;
  history: Array<{ status: EquipmentStatus; date: string; notes?: string }>;
}

export interface SelectedEquipmentInfo {
  id: string;
  name: string;
}

export type ItemCondition = 'سالم' | 'خسارت‌دار' | 'نقص فنی';

export interface ChecklistItem {
  id: string;
  name: string;
  condition: ItemCondition;
  accessories: string;
  notes?: string;
  unitId?: string;
  unitSerial?: string;
}

export interface Penalty {
  type: 'خسارت' | 'دیرکرد';
  description: string;
  amount: number;
  date: string;
}

export enum RequestType {
  ApprovedPlan = 'طرح مصوب',
  ClassProject = 'کار کلاسی / پروژه استاد',
  Event = 'رویداد',
}

export interface RentalRequest {
  id: string;
  studentName: string;
  studentId: string;
  department: string; // رشته تحصیلی
  contactNumber: string;
  email: string;
  projectTitle?: string;
  requestType?: RequestType;
  planCode?: string; // شماره/کد طرح مصوب
  professorName?: string; // نام استاد (مسیر کلاسی)
  courseName?: string; // نام درس/پروژه (مسیر کلاسی)
  eventOrgName?: string; // نام تشکل (مسیر رویداد)
  supportingDocFile?: File | null; // مدرک مسیر: مصوبه / معرفی‌نامه استاد / نامه تشکل
  supportingDocFileName?: string;
  culturalApprovalFile?: File | null; // تاییدیه معاونت فرهنگی (فقط رویداد)
  culturalApprovalFileName?: string;
  requestedEquipment: SelectedEquipmentInfo[];
  proposedStartDate: string; // ISO String
  proposedEndDate: string; // ISO String
  actualStartDate?: string; // ISO String
  actualEndDate?: string; // ISO String
  commitmentLetterSigned?: boolean; // Or path to file
  commitmentLetterFile?: File | null;
  commitmentLetterFileName?: string;
  notesByStudent?: string;
  notesByAdmin?: string;
  status: RequestStatus;
  requestDate: string; // ISO string for when the request was made
  history: Array<{ status: RequestStatus; date: string; changedBy: UserRole; notes?: string }>;
  deliveryItems?: ChecklistItem[];
  returnItems?: ChecklistItem[];
  penalties?: Penalty[];
}

export interface User {
  id: string;
  name: string;
  role: UserRole;
}

export enum KycStatus {
  Pending = 'در انتظار بررسی',
  Approved = 'تأیید شده',
  Rejected = 'رد شده',
}

export interface RegisteredUser {
  id: string;
  fullName: string;
  studentId: string;
  password: string;
  department: string;
  contactNumber: string;
  email: string;
  role: UserRole;
  active?: boolean;
  kycStatus?: KycStatus;
  kycRejectionReason?: string;
  kycIdDocKind?: 'shenasnameh' | 'melli';
  kycStudentCardFileName?: string;
  kycIdDocFileName?: string;
  kycVideoFileName?: string;
  kycSentenceId?: number;
  kycSentenceText?: string;
  kycSubmittedAt?: string;
}

export interface DateRange {
  from: { year: number; month: number; day: number } | null;
  to: { year: number; month: number; day: number } | null;
}
