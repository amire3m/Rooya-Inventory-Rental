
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
  Guest = 'مهمان',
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

export interface RentalRequest {
  id: string;
  studentName: string;
  studentId: string;
  department: string; // رشته تحصیلی
  contactNumber: string;
  email: string;
  projectTitle?: string;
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
}

export interface User {
  id: string;
  name: string;
  role: UserRole;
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
}

export interface DateRange {
  from: { year: number; month: number; day: number } | null;
  to: { year: number; month: number; day: number } | null;
}
