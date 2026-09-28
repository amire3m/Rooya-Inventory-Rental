
import React, { useState, useEffect, useCallback, useMemo, Component } from 'react';
import { createRoot } from 'react-dom/client';
import DatePicker, { DayRange, utils as DatePickerUtils } from 'react-modern-calendar-datepicker';


// Error boundary to isolate DatePicker crashes
class DatePickerErrorBoundary extends Component<{children: React.ReactNode}, {hasError: boolean, error: string}> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = { hasError: false, error: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message + '\n' + (error.stack || '') };
  }
  render() {
    if (this.state.hasError) {
      return <div className="text-red-600 bg-red-50 p-2 rounded text-sm" style={{direction: 'rtl'}}>
        خطا در انتخاب تاریخ: {this.state.error}
      </div>;
    }
    return this.props.children;
  }
}


import {
  Equipment, EquipmentStatus, EquipmentType, RentalRequest, RequestStatus, RequestType, UserRole, SelectedEquipmentInfo, DateRange as AppDateRange, RegisteredUser, ChecklistItem, ItemCondition, Penalty, EquipmentUnit, UnitStatus
} from './types';
import {
  INITIAL_EQUIPMENT, INITIAL_RENTAL_REQUESTS, UI_TEXTS, ROUTES, APP_NAME, ORG_NAME, IRIB_BLUE,
  equipmentDetailRoute, equipmentIdFromRoute, KYC_SENTENCES, fillKycSentence
} from './constants';
import {
  HomeIcon, ListIcon, PlusCircleIcon, UserCircleIcon, AdminIcon, LoginIcon, LogoutIcon, EditIcon, DeleteIcon,
  CheckCircleIcon, XCircleIcon, DocumentArrowDownIcon, ArrowUpTrayIcon, EyeIcon, CalendarDaysIcon, InformationCircleIcon,
  ChevronDownIcon, SearchIcon, LiveIcon
} from './components/icons';
import Modal from './components/Modal';
import TemplateEditorComponent from './components/TemplateEditor';
import { generateCommitmentLetterPDF } from './services/pdfService';
import { vazirmatnFontBase64, vazirmatnBoldBase64 } from './services/fontData';
import { db } from './services/db';
import type { ReportData } from './services/db';
// SCR Jalali/Gregorian converter functions - placeholder
const gregorian_jalali_dummy = true;

// Helper to convert AppDateRange to DayRange for DatePicker
const toDayRange = (dateRange: AppDateRange | undefined): DayRange | null => {
  if (!dateRange) return null;
  return { from: dateRange.from, to: dateRange.to };
};

// Helper to convert DayRange from DatePicker to AppDateRange
const fromDayRange = (dayRange: DayRange | null): AppDateRange => {
  return { from: dayRange?.from || null, to: dayRange?.to || null };
};

const formatDateForDisplay = (isoDate: string | undefined): string => {
  if (!isoDate) return '-';
  try {
    const date = new Date(isoDate);
    return date.toLocaleDateString('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch {
    return 'تاریخ نامعتبر';
  }
};

const isoToDatePicker = (isoDate?: string): { year: number; month: number; day: number } | null => {
  if (!isoDate) return null;
  try {
    const date = new Date(isoDate);
    const gy = date.getFullYear(), gm = date.getMonth() + 1, gd = date.getDate();
    const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    const gy2 = (gm > 2) ? (gy + 1) : gy;
    let days = 355666 + (365 * gy) + ~~((gy2 + 3) / 4) - ~~((gy2 + 99) / 100) + ~~((gy2 + 399) / 400) + gd + g_d_m[gm - 1];
    let jy = -1595 + (33 * ~~(days / 12053));
    days %= 12053;
    jy += 4 * ~~(days / 1461);
    days %= 1461;
    if (days > 365) { jy += ~~((days - 1) / 365); days = (days - 1) % 365; }
    const jm = (days < 186) ? 1 + ~~(days / 31) : 7 + ~~((days - 186) / 30);
    const jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
    return { year: jy, month: jm, day: jd };
  } catch { return null; }
};
const datePickerToIso = (dateObj?: { year: number; month: number; day: number } | null): string | undefined => {
  if (!dateObj) return undefined;
  try {
    let jy = dateObj.year + 1595;
    let days = -355668 + (365 * jy) + (~~(jy / 33) * 8) + ~~(((jy % 33) + 3) / 4) + dateObj.day + ((dateObj.month < 7) ? (dateObj.month - 1) * 31 : ((dateObj.month - 7) * 30) + 186);
    let gy = 400 * ~~(days / 146097);
    days %= 146097;
    if (days > 36524) { gy += 100 * ~~(--days / 36524); days %= 36524; if (days >= 365) days++; }
    gy += 4 * ~~(days / 1461);
    days %= 1461;
    if (days > 365) { gy += ~~((days - 1) / 365); days = (days - 1) % 365; }
    let gd = days + 1;
    const sal_a = [0, 31, ((gy % 4 === 0 && gy % 100 !== 0) || (gy % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let gm = 0;
    for (; gm < 13 && gd > sal_a[gm]; gm++) gd -= sal_a[gm];
    return new Date(gy, gm - 1, gd).toISOString();
  } catch { return undefined; }
};

const getInitialRoute = (): string => {
  const path = window.location.pathname;
  const routes = Object.values(ROUTES);
  if (routes.includes(path as any)) return path;
  if (equipmentIdFromRoute(path)) return path; // /equipment/:id detail page
  return ROUTES.HOME;
};

class ErrorBoundary extends React.Component<{children: React.ReactNode}, {hasError: boolean}> {
  constructor(props: {children: React.ReactNode}) { super(props); this.state = { hasError: false }; }
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) {
      return <div className="min-h-screen bg-gray-100 flex items-center justify-center p-8"><div className="bg-white rounded-lg shadow-xl p-8 max-w-md text-center"><h2 className="text-2xl font-bold text-red-600 mb-4">خطایی رخ داد</h2><p className="text-gray-600 mb-6">متأسفانه برنامه با خطایی مواجه شد. لطفاً صفحه را مجدداً بارگذاری کنید.</p><button onClick={() => { this.setState({ hasError: false }); window.location.href = ROUTES.HOME; }} className="btn-primary px-6 py-2 rounded-lg">بازگشت به صفحه اصلی</button></div></div>;
    }
    return this.props.children;
  }
}
const App: React.FC = () => {
  const [currentRoute, setCurrentRoute] = useState<string>(getInitialRoute());
  const [currentUser, setCurrentUser] = useState<RegisteredUser | null>(() => {
    try { const saved = localStorage.getItem('currentUser'); return saved ? JSON.parse(saved) : null; } catch { return null; }
  });
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [rentalRequests, setRentalRequests] = useState<RentalRequest[]>([]);
  const [systemMessage, setSystemMessage] = useState<{ type: 'success' | 'error' | 'info', text: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load data from API on mount, validating the server session
  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        const me = await db.getMe();
        if (!me) {
          localStorage.removeItem('currentUser');
          setCurrentUser(null);
          setEquipment(await db.getEquipment());
          return;
        }
        setCurrentUser(me);
        localStorage.setItem('currentUser', JSON.stringify(me));
        const isManager = me.role === UserRole.Admin || me.role === UserRole.Warehouse;
        const [eq, reqs, users] = await Promise.all([
          db.getEquipment(),
          isManager ? db.getRequests() : (me.role === UserRole.Student ? db.getMyRequests() : Promise.resolve([] as RentalRequest[])),
          me.role === UserRole.Admin ? db.getUsers() : Promise.resolve([] as RegisteredUser[]),
        ]);
        setEquipment(eq);
        setRentalRequests(reqs);
        setRegisteredUsers(users);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, []);

  useEffect(() => {
    if (registeredUsers.length > 0) {
      localStorage.setItem('registeredUsers', JSON.stringify(registeredUsers));
    }
  }, [registeredUsers]);


  useEffect(() => {
    if (equipment.length > 0) {
      localStorage.setItem('equipment', JSON.stringify(equipment));
    }
  }, [equipment]);

  useEffect(() => {
    if (rentalRequests.length > 0) {
      localStorage.setItem('rentalRequests', JSON.stringify(rentalRequests));
    }
  }, [rentalRequests]);

  useEffect(() => {
    if (systemMessage) {
      const timer = setTimeout(() => setSystemMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [systemMessage]);

  const navigate = (route: string) => {
    setCurrentRoute(route);
    window.history.pushState({ route }, '', route);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const route = window.location.pathname;
      const routes = Object.values(ROUTES);
      if (routes.includes(route as any) || equipmentIdFromRoute(route)) {
        setCurrentRoute(route);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleLogin = async (studentId: string, password: string): Promise<boolean> => {
    const user = await db.findUser(studentId, password);
    if (!user) return false;
    setCurrentUser(user);
    localStorage.setItem('currentUser', JSON.stringify(user));
    const isManager = user.role === UserRole.Admin || user.role === UserRole.Warehouse;
    const [eq, reqs] = await Promise.all([
      db.getEquipment(),
      isManager ? db.getRequests() : (user.role === UserRole.Student ? db.getMyRequests() : Promise.resolve([] as RentalRequest[])),
    ]);
    setEquipment(eq);
    setRentalRequests(reqs);
    if (user.role === UserRole.Admin) {
      setRegisteredUsers(await db.getUsers());
      navigate(ROUTES.ADMIN_DASHBOARD);
    } else if (isManager) {
      navigate(ROUTES.ADMIN_DASHBOARD);
    } else if (user.role === UserRole.Tech) {
      navigate(ROUTES.TECH_EQUIPMENT);
    } else {
      navigate(ROUTES.STUDENT_DASHBOARD);
    }
    return true;
  };

  const handleLogout = async () => {
    await db.logout();
    setCurrentUser(null);
    localStorage.removeItem('currentUser');
    navigate(ROUTES.LOGIN);
  };

  const showMessage = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setSystemMessage({ type, text });
  }, []);

  const studentRequests = useMemo(() => rentalRequests.filter(req => req.studentId === 'current_student_placeholder_id'), [rentalRequests]); // Placeholder ID
  const pendingAdminRequestsCount = useMemo(() => rentalRequests.filter(req => req.status === RequestStatus.Pending).length, [rentalRequests]);

  const handleUpdateRequestStatus = async (requestId: string, newStatus: RequestStatus, adminNotes?: string, actualStartDate?: string, actualEndDate?: string, patch?: { deliveryItems?: ChecklistItem[]; returnItems?: ChecklistItem[] }) => {
    let equipmentChanges: Array<{ id: string, newEqStatus: EquipmentStatus }> = [];
    let updatedRequest: RentalRequest | null = null;

    setRentalRequests(prevRequests => {
        const newRequests = prevRequests.map(req => {
            if (req.id === requestId) {
                const newHistoryEntry = { status: newStatus, date: new Date().toISOString(), changedBy: UserRole.Admin, notes: adminNotes };
                const updatedReq = {
                    ...req,
                    status: newStatus,
                    notesByAdmin: adminNotes,
                    history: [...(req.history || []), newHistoryEntry],
                    ...(patch && patch.deliveryItems ? { deliveryItems: patch.deliveryItems } : {}),
                    ...(patch && patch.returnItems ? { returnItems: patch.returnItems } : {}),
                };
                if (actualStartDate) updatedReq.actualStartDate = actualStartDate;
                if (actualEndDate) updatedReq.actualEndDate = actualEndDate;

                if (newStatus === RequestStatus.Delivered) {
                    updatedReq.requestedEquipment.forEach(reqEq => {
                        equipmentChanges.push({ id: reqEq.id, newEqStatus: EquipmentStatus.Rented });
                    });
                } else if (newStatus === RequestStatus.Returned) {
                    updatedReq.requestedEquipment.forEach(reqEq => {
                        equipmentChanges.push({ id: reqEq.id, newEqStatus: EquipmentStatus.Available });
                    });
                }
                updatedRequest = updatedReq;
                return updatedReq;
            }
            return req;
        });
        return newRequests;
    });

    // Persist to backend API
    if (updatedRequest) {
        const result = await db.updateRequest(updatedRequest);
        if (!result.ok) {
            if (result.conflicts && result.conflicts.length > 0) {
                showMessage('error', 'تداخل زمانی: ' + result.conflicts.map(c => c.name).join('، ') + ' در این بازه درخواست فعال دارد.');
            } else {
                showMessage('error', UI_TEXTS.errorOccurred);
            }
            setRentalRequests(await db.getRequests());
            return;
        }
    }

    if (equipmentChanges.length > 0) {
        const newEquipment = equipment.map(eq => {
            const change = equipmentChanges.find(c => c.id === eq.id);
            if (change) {
                return {
                    ...eq,
                    status: change.newEqStatus,
                    history: [...(eq.history || []), { status: change.newEqStatus, date: new Date().toISOString(), notes: `Status changed due to request ${requestId}` }]
                };
            }
            return eq;
        });
        setEquipment(newEquipment);
        // Persist equipment changes to backend API
        for (const eq of newEquipment) {
            const change = equipmentChanges.find(c => c.id === eq.id);
            if (change) {
                await db.updateEquipment(eq);
            }
        }
    }
    showMessage('success', UI_TEXTS.statusUpdatedSuccessfully);
  };


  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const renderHeader = () => {
    const userRole = currentUser ? currentUser.role : null;
    const activeClass = (route: string) => currentRoute === route ? 'bg-white text-[#00529B] shadow-sm' : 'text-white/90 hover:bg-white/10 hover:text-white';
    return (
    <>
    <header className="fixed top-0 left-0 right-0 z-40">
      <div className="h-[64px] bg-gradient-to-r from-[#00529B] via-[#0a5fb0] to-[#003a73] border-b border-white/10 shadow-[0_4px_24px_rgba(0,0,0,0.15)]">
      <div className="container mx-auto px-3 md:px-4 flex items-center gap-3 md:gap-4 justify-between h-full">
        <div className="flex items-center gap-3 shrink-0">
           <img src="/tolid-mark-white.png" alt="تولید دانشجویی" className="h-11 md:h-[52px] w-auto object-contain shrink-0" style={{filter:'drop-shadow(0 1px 3px rgba(0,0,0,0.45))'}} />
          <div className="leading-tight hidden sm:block">
            <h1 className="text-[13px] md:text-[14px] font-extrabold leading-snug tracking-tight text-white">{UI_TEXTS.appName}</h1>
            <p className="text-[10px] md:text-[11px] text-white/70 mt-1 leading-snug hidden md:block">{UI_TEXTS.orgName}</p>
          </div>
          <div className="hidden lg:flex items-center gap-1.5 mr-3 pr-3 border-r border-white/15">
            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.6)]"></span>
            <span className="text-[11px] font-medium text-white/80">سامانه فعال</span>
          </div>
        </div>
        <button
            onClick={() => setIsMobileNavOpen(v => !v)}
            className="lg:hidden shrink-0 p-2 min-w-[40px] min-h-[40px] rounded-md hover:bg-white/10 active:bg-white/20 flex items-center justify-center"
            aria-label="منو"
            aria-expanded={isMobileNavOpen}
          >
            <span className="space-y-1.5 block">
              <span className="block w-5 h-0.5 bg-white rounded"></span>
              <span className="block w-5 h-0.5 bg-white rounded"></span>
              <span className="block w-5 h-0.5 bg-white rounded"></span>
            </span>
          </button>
        <nav className={`flex items-center gap-1 max-lg:fixed max-lg:top-[64px] max-lg:inset-x-0 max-lg:bg-gradient-to-b max-lg:from-[#00529B] max-lg:to-[#003a73] max-lg:p-3 max-lg:flex-col max-lg:items-stretch max-lg:gap-1.5 max-lg:shadow-xl max-lg:border-t max-lg:border-white/10 max-lg:z-50 ${isMobileNavOpen ? 'max-lg:flex' : 'max-lg:hidden'} lg:flex lg:gap-1.5 lg:overflow-visible overflow-x-auto scrollbar-none max-lg:max-h-[calc(100vh-64px)] max-lg:overflow-y-auto`}>
          <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.LIVE); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-bold whitespace-nowrap min-h-[34px] transition relative ${currentRoute===ROUTES.LIVE ? 'bg-white text-[#C1272D]' : 'bg-[#C1272D] text-white hover:bg-[#a52024] shadow-sm'}`}><span className="relative flex h-2 w-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span></span> پخش زنده</button>
          <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.HOME); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition ${activeClass(ROUTES.HOME)}`}><HomeIcon className="w-4 h-4" /> صفحه اصلی</button>
          <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.EQUIPMENT_LIST); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition ${currentRoute === ROUTES.EQUIPMENT_LIST || equipmentIdFromRoute(currentRoute) ? 'bg-white text-[#00529B] shadow-sm' : activeClass(ROUTES.EQUIPMENT_LIST)}`}><ListIcon className="w-4 h-4" /> تجهیزات</button>
          {currentUser && (
            <>
              {userRole === UserRole.Student && (
                <>
                  <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.STUDENT_REQUEST); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition ${currentRoute===ROUTES.STUDENT_REQUEST ? 'bg-white text-[#00529B]' : 'bg-emerald-500 text-white hover:bg-emerald-400 shadow-sm'}`}><PlusCircleIcon className="w-4 h-4" /> ثبت درخواست</button>
                  <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.STUDENT_DASHBOARD); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition ${activeClass(ROUTES.STUDENT_DASHBOARD)}`}><UserCircleIcon className="w-4 h-4" /> پنل من</button>
                </>
              )}
              {(userRole === UserRole.Admin || userRole === UserRole.Warehouse) && (
                <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.ADMIN_DASHBOARD); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition relative ${activeClass(ROUTES.ADMIN_DASHBOARD)}`}>
                  <AdminIcon className="w-4 h-4" /> درخواست‌ها
                  {pendingAdminRequestsCount > 0 && (
                     <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[11px] font-bold leading-none text-white bg-red-500 rounded-full shadow-sm">
                       {pendingAdminRequestsCount}
                     </span>
                  )}
                </button>
              )}
              {userRole === UserRole.Admin && (
                <>
                  <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.ADMIN_EQUIPMENT); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition ${activeClass(ROUTES.ADMIN_EQUIPMENT)}`}><EditIcon className="w-4 h-4" /> تجهیزات</button>
                  <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.ADMIN_USERS); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition ${activeClass(ROUTES.ADMIN_USERS)}`}><UserCircleIcon className="w-4 h-4" /> کاربران</button>
                  <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.ADMIN_KYC); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition ${activeClass(ROUTES.ADMIN_KYC)}`}><EyeIcon className="w-4 h-4" /> احراز هویت</button>
                  <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.ADMIN_TEMPLATE); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition ${activeClass(ROUTES.ADMIN_TEMPLATE)}`}><DocumentArrowDownIcon className="w-4 h-4" /> تعهدنامه</button>
                </>
              )}
              {userRole === UserRole.Tech && (
                <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.TECH_EQUIPMENT); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition ${activeClass(ROUTES.TECH_EQUIPMENT)}`}><EditIcon className="w-4 h-4" /> وضعیت تجهیزات</button>
              )}
              {(userRole === UserRole.Admin || userRole === UserRole.Warehouse) && (
                <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.ADMIN_REPORTS); }} className={`px-3 py-2 rounded-full flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap min-h-[34px] transition ${activeClass(ROUTES.ADMIN_REPORTS)}`}><ListIcon className="w-4 h-4" /> گزارش‌ها</button>
              )}
              <div className="flex items-center gap-1.5 lg:mr-1">
                <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.PROFILE); }} className="flex items-center gap-2 bg-white/10 hover:bg-white/15 backdrop-blur rounded-full pl-1 pr-3 py-1 border border-white/15 transition" title={UI_TEXTS.changePasswordTitle}>
                  <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-[#00529B] font-bold text-xs shrink-0">{currentUser.fullName.trim().charAt(0)}</div>
                  <span className="hidden lg:inline text-xs font-medium text-white max-w-[90px] truncate">{currentUser.fullName.trim().split(/\s+/)[0]}</span>
                  <UserCircleIcon className="w-3.5 h-3.5 text-white/70 hidden lg:block" />
                </button>
                <button onClick={() => { setIsMobileNavOpen(false); handleLogout(); }} className="w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-sm transition" title={UI_TEXTS.logout} aria-label="خروج"><LogoutIcon className="w-4 h-4" /></button>
              </div>
            </>
          )}
          {!currentUser && currentRoute !== ROUTES.LOGIN && (
            <button onClick={() => { setIsMobileNavOpen(false); navigate(ROUTES.LOGIN); }} className="bg-white text-[#00529B] text-[13px] font-bold px-5 py-2 rounded-full flex items-center gap-1.5 min-h-[34px] shadow-md hover:bg-gray-50 transition"><LoginIcon className="w-4 h-4" /> ورود / ثبت‌نام</button>
          )}
        </nav>
      </div>
      </div>
    </header>
      {isMobileNavOpen && (
        <div className="lg:hidden fixed inset-0 top-[64px] bg-black/40 z-30" onClick={() => setIsMobileNavOpen(false)} aria-hidden="true" />
      )}
    </>
    );
  };

  const renderSystemMessage = () => {
    if (!systemMessage) return null;
    const bgColor = systemMessage.type === 'success' ? 'bg-green-500' : systemMessage.type === 'error' ? 'bg-red-500' : 'bg-blue-500';
    return (
      <div className={`fixed bottom-5 right-5 ${bgColor} text-white p-4 rounded-lg shadow-xl z-50 animate-fadeInOut`}>
        {systemMessage.text}
        <button onClick={() => setSystemMessage(null)} className="ml-4 float-left text-xl font-bold">&times;</button>
      </div>
    );
  };

  const renderContent = () => {
    const userRole = currentUser ? currentUser.role : null;

    const guestRoutes = [ROUTES.HOME, ROUTES.LIVE, ROUTES.LOGIN, ROUTES.REGISTER, ROUTES.EQUIPMENT_LIST];
    const isEquipmentDetail = equipmentIdFromRoute(currentRoute) !== null;
    if (!currentUser && !guestRoutes.includes(currentRoute) && !isEquipmentDetail) {
        navigate(ROUTES.LOGIN);
        return <LoginPage onLogin={handleLogin} onNavigate={navigate} />;
    }

    if (isEquipmentDetail) {
      const eqId = equipmentIdFromRoute(currentRoute)!;
      const item = equipment.find(e => e.id === eqId);
      return <EquipmentDetailPage item={item} equipment={equipment} rentalRequests={rentalRequests} currentUser={currentUser} onNavigate={navigate} />;
    }

    switch (currentRoute) {
      case ROUTES.LIVE:
        return <LiveTVPage onNavigate={navigate} />;
      case ROUTES.HOME:
        return <HomePage onNavigate={navigate} currentUser={currentUser}/>;
      case ROUTES.LOGIN:
        return <LoginPage onLogin={handleLogin} onNavigate={navigate} />;
      case ROUTES.REGISTER:
        return <RegisterPage registeredUsers={registeredUsers} onRegister={async (user) => {
          setRegisteredUsers(prev => [...prev, user]);
          showMessage('success', UI_TEXTS.registerSuccess);
          navigate(ROUTES.LOGIN);
        }} onNavigate={navigate} />;
      case ROUTES.EQUIPMENT_LIST:
        return <EquipmentListPage equipment={equipment} rentalRequests={rentalRequests} onNavigate={navigate} />;
      case ROUTES.STUDENT_REQUEST:
        if (userRole !== UserRole.Student) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <RentalRequestForm
                  availableEquipment={equipment.filter(e => e.status === EquipmentStatus.Available || e.status === EquipmentStatus.Rented)}
                  allEquipment={equipment}
                  rentalRequests={rentalRequests}
                  currentUser={currentUser as RegisteredUser}
                  onSubmit={async (newRequest) => {
                    const newId = `req${rentalRequests.length + 1 + Date.now()}`;
                    const finalNewRequest = {
                        ...newRequest,
                        id: newId,
                        studentId: (currentUser as RegisteredUser).studentId,
                        studentName: (currentUser as RegisteredUser).fullName,
                        department: (currentUser as RegisteredUser).department,
                        contactNumber: (currentUser as RegisteredUser).contactNumber,
                        email: (currentUser as RegisteredUser).email,
                        requestDate: new Date().toISOString(),
                        status: RequestStatus.Pending,
                        history: [{ status: RequestStatus.Pending, date: new Date().toISOString(), changedBy: UserRole.Student }]
                    };
                    const result = await db.addRequest(finalNewRequest);
                    if (!result.ok) {
                      if (result.conflicts && result.conflicts.length > 0) {
                        showMessage('error', UI_TEXTS.conflictErrorTitle + ': ' + result.conflicts.map(c => c.name).join('، ') + ' در بازه انتخابی در دسترس نیست.');
                      } else {
                        showMessage('error', UI_TEXTS.errorOccurred);
                      }
                      return;
                    }
                    if (newRequest.commitmentLetterFile) {
                      const uploaded = await db.uploadCommitment(newId, newRequest.commitmentLetterFile);
                      if (!uploaded) {
                        showMessage('error', 'درخواست ثبت شد اما آپلود فایل تعهدنامه ناموفق بود.');
                      }
                    }
                    if (newRequest.supportingDocFile) {
                      const uploaded = await db.uploadRequestDoc(newId, 'supporting-doc', newRequest.supportingDocFile);
                      if (uploaded) finalNewRequest.supportingDocFileName = newRequest.supportingDocFile.name;
                      else showMessage('error', 'درخواست ثبت شد اما آپلود مدرک مسیر ناموفق بود.');
                    }
                    if (newRequest.culturalApprovalFile) {
                      const uploaded = await db.uploadRequestDoc(newId, 'cultural-approval', newRequest.culturalApprovalFile);
                      if (uploaded) finalNewRequest.culturalApprovalFileName = newRequest.culturalApprovalFile.name;
                      else showMessage('error', 'درخواست ثبت شد اما آپلود تأییدیه معاونت فرهنگی ناموفق بود.');
                    }
                    setRentalRequests(prev => [...prev, finalNewRequest]);
                    showMessage('success', UI_TEXTS.requestSubmittedSuccessfully);
                    navigate(ROUTES.STUDENT_DASHBOARD);
                  }}
                  onShowMessage={showMessage}
                />;
      case ROUTES.STUDENT_DASHBOARD:
        if (userRole !== UserRole.Student) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <StudentDashboard requests={rentalRequests.filter(r => r.studentId === (currentUser as RegisteredUser).studentId)} equipmentList={equipment} currentUser={currentUser} />;
      case ROUTES.ADMIN_DASHBOARD:
        if (userRole !== UserRole.Admin && userRole !== UserRole.Warehouse) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <AdminDashboard
                  requests={rentalRequests}
                  equipmentList={equipment}
                  onUpdateRequestStatus={handleUpdateRequestStatus}
                  onShowMessage={showMessage}
                />;
      case ROUTES.ADMIN_TEMPLATE:
        if (userRole !== UserRole.Admin) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <TemplateEditorComponent onShowMessage={showMessage} />;
      case ROUTES.ADMIN_EQUIPMENT:
        if (userRole !== UserRole.Admin) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <AdminEquipmentManagement
                  equipment={equipment}
                  onAddEquipment={async (newEq) => {
                    const newEquipment = { ...newEq, id: `eq${Date.now()}`, history: [{status: newEq.status, date: new Date().toISOString()}] };
                    await db.addEquipment(newEquipment);
                    setEquipment(prev => [...prev, newEquipment]);
                    showMessage('success', UI_TEXTS.equipmentAddedSuccessfully);
                  }}
                  onUpdateEquipment={async (updatedEq) => {
                    const updated = {...updatedEq, history: [...(updatedEq.history || []), {status: updatedEq.status, date: new Date().toISOString(), notes: "ویرایش توسط ادمین"}]};
                    await db.updateEquipment(updated);
                    setEquipment(prev => prev.map(eq => eq.id === updated.id ? updated : eq));
                    showMessage('success', UI_TEXTS.equipmentUpdatedSuccessfully);
                  }}
                  onDeleteEquipment={async (eqId) => {
                    const isInActiveRequest = rentalRequests.some(req =>
                        req.requestedEquipment.some(reqEq => reqEq.id === eqId) &&
                        (req.status === RequestStatus.Approved || req.status === RequestStatus.Delivered)
                    );
                    if (isInActiveRequest) {
                        showMessage('error', "این تجهیز در یک درخواست فعال قرار دارد و قابل حذف نیست.");
                        return;
                    }
                    await db.deleteEquipment(eqId);
                    setEquipment(prev => prev.filter(eq => eq.id !== eqId));
                    showMessage('success', UI_TEXTS.equipmentDeletedSuccessfully);
                  }}
                />;
      case ROUTES.ADMIN_USERS:
        if (userRole !== UserRole.Admin) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <AdminUserManagement
                  users={registeredUsers}
                  currentUsername={(currentUser as RegisteredUser).studentId}
                  onShowMessage={showMessage}
                  onDataChanged={async () => {
                    setRegisteredUsers(await db.getUsers());
                  }}
                />;
      case ROUTES.ADMIN_KYC:
        if (userRole !== UserRole.Admin) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <KycAdminPage onShowMessage={showMessage} />;
      case ROUTES.ADMIN_REPORTS:
        if (userRole !== UserRole.Admin && userRole !== UserRole.Warehouse) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <ReportsPage onShowMessage={showMessage} />;
      case ROUTES.TECH_EQUIPMENT:
        if (userRole !== UserRole.Admin && userRole !== UserRole.Tech) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <TechEquipmentPanel equipment={equipment} onShowMessage={showMessage} onDataChanged={async () => {
          setEquipment(await db.getEquipment());
        }} />;
      case ROUTES.PROFILE:
        if (!currentUser) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <ProfilePage user={currentUser} onShowMessage={showMessage} />;
      default:
        return <HomePage onNavigate={navigate} currentUser={currentUser} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col pt-[72px] bg-gray-50">
      {renderHeader()}
      <main className="flex-grow container mx-auto px-4 py-6 md:px-6 md:py-8">
        {renderContent()}
      </main>
      <footer className="bg-gray-700 text-white text-center p-4">
        <p>&copy; {new Date().getFullYear()} {UI_TEXTS.orgName}. تمامی حقوق محفوظ است.</p>
      </footer>
      {renderSystemMessage()}
      <StyleInjector />
    </div>
  );
};

const StyleInjector: React.FC = () => {
    useEffect(() => {
    // Load Vazirmatn font via JS Font Loading API (more reliable than inline @font-face for large base64)
    const loadFont = async () => {
      try {
        const regular = new FontFace('Vazirmatn', `url(data:font/ttf;base64,${vazirmatnFontBase64})`);
        await regular.load();
        document.fonts.add(regular);
      } catch {}
      try {
        const bold = new FontFace('Vazirmatn', `url(data:font/ttf;base64,${vazirmatnBoldBase64})`, { weight: 'bold' });
        await bold.load();
        document.fonts.add(bold);
      } catch {}
      document.body.style.fontFamily = "'Vazirmatn', 'Tahoma', 'Helvetica Neue', Arial, sans-serif";
    };
    loadFont();

    const style = document.createElement('style');
    style.textContent = `
      body { font-family: 'Tahoma', 'Helvetica Neue', Arial, sans-serif; }
      @keyframes fadeInOut {
        0%, 100% { opacity: 0; transform: translateY(20px); }
        10%, 90% { opacity: 1; transform: translateY(0); }
      }
      .animate-fadeInOut {
        animation: fadeInOut 5s ease-in-out forwards;
      }
      @keyframes marquee {
        from { transform: translateX(0); }
        to { transform: translateX(-50%); }
      }
      .custom-scroll::-webkit-scrollbar {
        width: 8px;
        height: 8px;
      }
      .custom-scroll::-webkit-scrollbar-track {
        background: #f1f1f1;
        border-radius: 4px;
      }
      .custom-scroll::-webkit-scrollbar-thumb {
        background: ${IRIB_BLUE};
        border-radius: 4px;
      }
      .custom-scroll::-webkit-scrollbar-thumb:hover {
        background: #003d73;
      }
    `;
    document.head.appendChild(style);
    return () => { try { document.head.removeChild(style); } catch {} };
  }, []);
  return null;
};

const CrewHeroSVG: React.FC = () => {
  const Star = ({x,y,s,c,r=0}:{x:number;y:number;s:number;c:string;r?:number}) => (
    <path d="M0,-12 L3,-3 L12,0 L3,3 L0,12 L-3,3 L-12,0 L-3,-3 Z" fill={c} transform={`translate(${x},${y}) scale(${s}) rotate(${r})`} />
  );
  return (
    <svg viewBox="0 0 920 560" className="w-full h-auto select-none" role="img" aria-label="دانشجویان در حال تولید با تجهیزات استودیو">
      <style>{`@keyframes hfFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}@keyframes hfFloat2{0%,100%{transform:translateY(0)}50%{transform:translateY(7px)}}`}</style>

      {/* soft blobs */}
      <circle cx="240" cy="130" r="120" fill="#FF4D2E" opacity="0.08" />
      <circle cx="760" cy="420" r="150" fill="#0B3D91" opacity="0.07" />

      {/* doodles */}
      <Star x={110} y={90} s={1.4} c="#FFC400" r={12} />
      <Star x={840} y={110} s={1} c="#FF4D2E" r={-10} />
      <Star x={80} y={330} s={0.9} c="#0B3D91" r={20} />
      <Star x={870} y={300} s={0.8} c="#00AA5D" r={5} />
      <path d="M60,200 q14,-16 28,0 t28,0" stroke="#0B3D91" strokeWidth="3.5" fill="none" strokeLinecap="round" opacity="0.5"/>
      <path d="M820,470 q14,-16 28,0 t28,0" stroke="#FF4D2E" strokeWidth="3.5" fill="none" strokeLinecap="round" opacity="0.5"/>
      <circle cx="150" cy="440" r="20" fill="none" stroke="#FF4D2E" strokeWidth="3.5" strokeDasharray="10 8" opacity="0.6"/>
      <circle cx="820" cy="70" r="16" fill="none" stroke="#00AA5D" strokeWidth="3.5" strokeDasharray="9 7" opacity="0.6"/>
      <path d="M175,120 l26,-26 m0,0 l-8,1 m8,-1 l-1,8" stroke="#0B3D91" strokeWidth="3.5" strokeLinecap="round" fill="none" opacity="0.55"/>

      {/* ground shadows */}
      <ellipse cx="330" cy="520" rx="130" ry="18" fill="#0B3D91" opacity="0.08"/>
      <ellipse cx="620" cy="528" rx="120" ry="16" fill="#0B3D91" opacity="0.08"/>
      <ellipse cx="790" cy="512" rx="90" ry="14" fill="#0B3D91" opacity="0.08"/>

      {/* ===== BOY with TRIPOD (back-left) ===== */}
      <g transform="translate(120,255)">
        {/* tripod */}
        <g stroke="#0B3D91" strokeWidth="7" strokeLinecap="round">
          <line x1="10" y1="40" x2="-38" y2="215"/>
          <line x1="10" y1="40" x2="58" y2="215"/>
          <line x1="10" y1="40" x2="8" y2="215"/>
        </g>
        <rect x="-22" y="6" width="64" height="40" rx="8" fill="#0B3D91"/>
        <circle cx="10" cy="26" r="13" fill="#FFC400" stroke="#0B3D91" strokeWidth="4"/>
        <circle cx="10" cy="26" r="5" fill="#0B3D91"/>
        <rect x="16" y="-4" width="18" height="12" rx="4" fill="#FF4D2E"/>
        {/* boy standing behind tripod, hand on it */}
        <g>
          {/* legs */}
          <rect x="76" y="150" width="20" height="70" rx="10" fill="#20365c"/>
          <rect x="102" y="150" width="20" height="70" rx="10" fill="#20365c"/>
          <ellipse cx="86" cy="224" rx="16" ry="7" fill="#0B3D91"/>
          <ellipse cx="112" cy="224" rx="16" ry="7" fill="#0B3D91"/>
          {/* body tunic */}
          <path d="M74,62 Q99,50 124,62 L130,158 Q99,170 68,158 Z" fill="#FF4D2E"/>
          {/* left arm to tripod */}
          <path d="M76,75 Q52,90 40,58" stroke="#FF4D2E" strokeWidth="13" fill="none" strokeLinecap="round"/>
          <circle cx="40" cy="56" r="8" fill="#E8B48C"/>
          {/* right arm waving */}
          <path d="M122,75 Q146,60 152,34" stroke="#FF4D2E" strokeWidth="13" fill="none" strokeLinecap="round"/>
          <circle cx="153" cy="30" r="8.5" fill="#E8B48C"/>
          {/* head + hair */}
          <circle cx="99" cy="18" r="27" fill="#E8B48C"/>
          <path d="M72,14 A27,27 0 0 1 126,14 L126,8 Q99,-14 72,8 Z" fill="#2b1c12"/>
          {/* face */}
          <circle cx="90" cy="20" r="3" fill="#1e1e1e"/>
          <circle cx="108" cy="20" r="3" fill="#1e1e1e"/>
          <path d="M92,30 Q99,36 106,30" stroke="#1e1e1e" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
          <circle cx="82" cy="27" r="4" fill="#FF8A65" opacity="0.5"/>
          <circle cx="116" cy="27" r="4" fill="#FF8A65" opacity="0.5"/>
        </g>
      </g>

      {/* ===== GIRL with CAMERA (front-center) ===== */}
      <g transform="translate(345,215)">
        {/* speech bubble */}
        <g style={{animation:'hfFloat 4.5s ease-in-out infinite'}}>
          <rect x="-40" y="-150" width="196" height="58" rx="18" fill="#fff" stroke="#0B3D91" strokeWidth="4"/>
          <path d="M30,-92 l14,24 l-30,-4 Z" fill="#fff" stroke="#0B3D91" strokeWidth="4" strokeLinejoin="round"/>
          <text x="58" y="-113" textAnchor="middle" fontSize="24" fontWeight="900" fill="#0B3D91" style={{fontFamily:"'Vazirmatn','Tahoma',sans-serif"}}>قاب آماده‌ست!</text>
        </g>
        {/* legs */}
        <rect x="58" y="185" width="22" height="80" rx="11" fill="#173a75"/>
        <rect x="88" y="185" width="22" height="80" rx="11" fill="#173a75"/>
        <ellipse cx="69" cy="269" rx="17" ry="7" fill="#0B3D91"/>
        <ellipse cx="99" cy="269" rx="17" ry="7" fill="#0B3D91"/>
        {/* long modest tunic */}
        <path d="M46,64 Q75,50 104,64 L116,196 Q75,210 34,196 Z" fill="#0B3D91"/>
        <circle cx="75" cy="120" r="5" fill="#FFC400"/>
        <circle cx="75" cy="140" r="5" fill="#FFC400"/>
        {/* hijab: purple, full cover + drape */}
        <path d="M75,-42 A38,38 0 1 0 75,46 L75,52 Q52,60 40,74 L110,74 Q98,60 75,52 L75,46 A38,38 0 0 0 75,-42 Z" fill="#4A148C"/>
        <path d="M40,72 Q75,96 110,72 L112,96 Q75,116 38,96 Z" fill="#4A148C"/>
        {/* face opening */}
        <ellipse cx="76" cy="6" rx="21" ry="23" fill="#F2C49B"/>
        {/* features */}
        <circle cx="68" cy="4" r="3" fill="#1e1e1e"/>
        <circle cx="84" cy="4" r="3" fill="#1e1e1e"/>
        <path d="M70,14 Q76,19 82,14" stroke="#1e1e1e" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <circle cx="62" cy="11" r="4" fill="#FF8A65" opacity="0.5"/>
        <circle cx="90" cy="11" r="4" fill="#FF8A65" opacity="0.5"/>
        {/* arms: both up holding camera to eye */}
        <path d="M50,74 Q36,44 52,20" stroke="#0B3D91" strokeWidth="14" fill="none" strokeLinecap="round"/>
        <path d="M100,74 Q112,44 100,20" stroke="#0B3D91" strokeWidth="14" fill="none" strokeLinecap="round"/>
        {/* camera at eye level */}
        <g transform="translate(43,2) rotate(-4)">
          <rect x="0" y="0" width="66" height="42" rx="9" fill="#FF4D2E" stroke="#0B3D91" strokeWidth="4"/>
          <circle cx="33" cy="21" r="14" fill="#fff" stroke="#0B3D91" strokeWidth="4"/>
          <circle cx="33" cy="21" r="6" fill="#0B3D91"/>
          <rect x="8" y="-9" width="18" height="10" rx="3" fill="#FFC400" stroke="#0B3D91" strokeWidth="3.5"/>
          <circle cx="56" cy="10" r="3.5" fill="#FFC400"/>
        </g>
      </g>

      {/* ===== BOY with BOOM MIC (right) ===== */}
      <g transform="translate(640,235)">
        <g style={{animation:'hfFloat2 5s ease-in-out infinite'}}>
          <rect x="28" y="-160" width="150" height="56" rx="18" fill="#0B3D91"/>
          <path d="M60,-104 l-6,22 l-22,-12 Z" fill="#0B3D91"/>
          <text x="103" y="-124" textAnchor="middle" fontSize="23" fontWeight="900" fill="#fff" style={{fontFamily:"'Vazirmatn','Tahoma',sans-serif"}}>صدا حله!</text>
        </g>
        {/* legs */}
        <rect x="44" y="170" width="21" height="72" rx="10.5" fill="#5b4632"/>
        <rect x="72" y="170" width="21" height="72" rx="10.5" fill="#5b4632"/>
        <ellipse cx="54" cy="246" rx="16" ry="7" fill="#0B3D91"/>
        <ellipse cx="82" cy="246" rx="16" ry="7" fill="#0B3D91"/>
        {/* shirt */}
        <path d="M34,58 Q64,44 94,58 L102,178 Q64,190 26,178 Z" fill="#00AA5D"/>
        {/* boom arm up-right */}
        <path d="M92,72 Q120,40 138,8" stroke="#00AA5D" strokeWidth="14" fill="none" strokeLinecap="round"/>
        <circle cx="140" cy="4" r="9" fill="#E0A87A"/>
        {/* boom pole */}
        <g transform="rotate(-38 140 4)">
          <line x1="140" y1="4" x2="140" y2="-118" stroke="#0B3D91" strokeWidth="7" strokeLinecap="round"/>
          <rect x="129" y="-156" width="22" height="42" rx="11" fill="#0B3D91"/>
          <circle cx="140" cy="-160" r="15" fill="#fff" stroke="#0B3D91" strokeWidth="4" strokeDasharray="5 4"/>
        </g>
        {/* other arm on hip */}
        <path d="M38,74 Q20,100 40,116" stroke="#00AA5D" strokeWidth="13" fill="none" strokeLinecap="round"/>
        {/* head + hair + beard */}
        <circle cx="64" cy="16" r="28" fill="#E0A87A"/>
        <path d="M36,12 A28,28 0 0 1 92,12 L92,6 Q64,-16 36,6 Z" fill="#1a120b"/>
        <path d="M40,28 Q64,48 88,28 L88,36 Q64,54 40,36 Z" fill="#1a120b" opacity="0.85"/>
        <circle cx="54" cy="18" r="3" fill="#1e1e1e"/>
        <circle cx="74" cy="18" r="3" fill="#1e1e1e"/>
        <path d="M56,28 Q64,33 72,28" stroke="#1e1e1e" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        {/* headphones */}
        <path d="M38,8 A26,26 0 0 1 90,8" stroke="#FF4D2E" strokeWidth="7" fill="none" strokeLinecap="round"/>
        <rect x="28" y="2" width="14" height="22" rx="7" fill="#FF4D2E"/>
        <rect x="86" y="2" width="14" height="22" rx="7" fill="#FF4D2E"/>
      </g>

      {/* ===== GIRL with CLAPPERBOARD (front-right, smaller) ===== */}
      <g transform="translate(835,330) scale(0.92)">
        {/* legs */}
        <rect x="26" y="160" width="19" height="66" rx="9.5" fill="#8a3b12"/>
        <rect x="50" y="160" width="19" height="66" rx="9.5" fill="#8a3b12"/>
        <ellipse cx="35" cy="230" rx="14" ry="6" fill="#0B3D91"/>
        <ellipse cx="60" cy="230" rx="14" ry="6" fill="#0B3D91"/>
        {/* tunic yellow */}
        <path d="M18,58 Q45,45 72,58 L82,168 Q45,180 8,168 Z" fill="#FFC400"/>
        {/* hijab green */}
        <path d="M45,-36 A33,33 0 1 0 45,40 L45,46 Q26,52 16,64 L74,64 Q64,52 45,46 L45,40 A33,33 0 0 0 45,-36 Z" fill="#00AA5D"/>
        <path d="M16,62 Q45,82 74,62 L76,84 Q45,100 14,84 Z" fill="#00AA5D"/>
        <ellipse cx="45" cy="4" rx="18" ry="20" fill="#F2C49B"/>
        <circle cx="38" cy="2" r="2.8" fill="#1e1e1e"/>
        <circle cx="52" cy="2" r="2.8" fill="#1e1e1e"/>
        <path d="M39,11 Q45,16 51,11" stroke="#1e1e1e" strokeWidth="2.3" fill="none" strokeLinecap="round"/>
        {/* clapperboard in front */}
        <g transform="translate(-26,96) rotate(-8)">
          <rect x="0" y="16" width="72" height="44" rx="6" fill="#fff" stroke="#0B3D91" strokeWidth="4"/>
          <rect x="0" y="0" width="72" height="18" rx="4" fill="#0B3D91"/>
          <path d="M10,0 l10,18 M30,0 l10,18 M50,0 l10,18" stroke="#FFC400" strokeWidth="7"/>
        </g>
        {/* arm holding it */}
        <path d="M20,72 Q6,88 2,104" stroke="#FFC400" strokeWidth="12" fill="none" strokeLinecap="round"/>
      </g>
    </svg>
  );
};

const LiveTVPage: React.FC<{onNavigate: (r:string)=>void}> = ({onNavigate}) => {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const hlsRef = React.useRef<any>(null);
  const [levels, setLevels] = useState<{height:number, bitrate:number}[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1); // -1 = auto
  const [showQuality, setShowQuality] = useState(false);
  const ROOYA_LOGO = 'https://raw.githubusercontent.com/shayanline/iptv-iran/main/assets/logos/RoyaTV.ir.png';
  const MASTER = '/api/live/rooya/master.m3u8';

  useEffect(()=>{
    const video = videoRef.current;
    if (!video) return;
    let hls:any = null;
    const load = async () => {
      try { hlsRef.current?.destroy?.(); } catch {}
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = MASTER;
        video.play().catch(()=>{});
        // native HLS does auto quality — no level UI
        setLevels([{height:720,bitrate:2800000},{height:480,bitrate:1400000},{height:240,bitrate:400000}]);
      } else {
        if (!(window as any).Hls) {
          await new Promise<void>((res, rej)=>{
            const s=document.createElement('script');
            s.src='https://cdn.jsdelivr.net/npm/hls.js@1.5.7/dist/hls.min.js';
            s.onload=()=>res();
            s.onerror=()=>rej();
            document.head.appendChild(s);
          });
        }
        const Hls = (window as any).Hls;
        if (Hls && Hls.isSupported()) {
          hls = new Hls({ enableWorker:true, capLevelToPlayerSize:true, liveSyncDurationCount:5, liveMaxLatencyDurationCount:15, maxBufferLength:40, maxMaxBufferLength:80, maxBufferSize:80*1000*1000, maxBufferHole:0.5, nudgeOffset:0.1, nudgeMaxRetry:5, liveDurationInfinity:true, lowLatencyMode:false, abrEwmaDefaultEstimate:800000 });
          hlsRef.current = hls;
          hls.loadSource(MASTER);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, (_:any, data:any)=>{
            const lvls = (hls.levels || []).map((l:any)=>({height:l.height, bitrate:l.bitrate}));
            setLevels(lvls);
            hls.currentLevel = -1;
            setCurrentLevel(-1);
            video.play().catch(()=>{});
          });
          hls.on(Hls.Events.LEVEL_SWITCHED, (_:any, data:any)=>{
            if (hls.autoLevelEnabled) setCurrentLevel(-1);
            else setCurrentLevel(data.level);
          });
          hls.on(Hls.Events.ERROR, (_:any, data:any)=>{
            if (data.fatal) {
              if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
              else if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
            }
          });
        } else {
          video.src = MASTER;
        }
      }
    };
    load();
    return ()=>{ try{ hlsRef.current?.destroy?.(); }catch{} };
  }, []);

  const setQuality = (idx:number) => {
    const hls = hlsRef.current;
    if (hls) {
      if (idx === -1) { hls.currentLevel = -1; setCurrentLevel(-1); }
      else {
        // map UI index to hls level index (hls.levels sorted low->high, our UI 720/480/240 high->low)
        // find level with matching height
        const targetH = [720,480,240][idx];
        const lvlIdx = (hls.levels || []).findIndex((l:any)=>l.height===targetH);
        hls.currentLevel = lvlIdx !== -1 ? lvlIdx : idx;
        setCurrentLevel(idx);
      }
    }
  };

  return (
    <div className="-mx-4 md:-mx-6 lg:-mx-8 -mt-6 md:-mt-8 bg-[#070A14] pb-8">
      <div className="bg-[#0B3D91] text-white py-2.5 px-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
          <span className="text-xs font-black tracking-widest">پخش زنده — شبکه رویا</span>
          <span className="text-[10px] bg-red-500 text-white px-1.5 py-0.5 rounded font-black hidden sm:inline">LIVE</span>
          <span className="hidden sm:inline text-[10px] bg-white text-[#0B3D91] px-2 py-0.5 rounded-full font-black">خودکار • Auto</span>
        </div>
        <button onClick={()=>onNavigate(ROUTES.HOME)} className="text-xs bg-white/15 hover:bg-white/25 px-3 py-1 rounded-full transition">بازگشت ←</button>
      </div>

      <div className="container mx-auto px-4 pt-4">
        <div className="max-w-4xl mx-auto">
          <div className="relative bg-black rounded-2xl overflow-hidden border-[3px] border-[#0B3D91] shadow-[8px_8px_0_rgba(11,61,145,1)] aspect-video group">
            <video ref={videoRef} controls playsInline autoPlay muted className="absolute inset-0 w-full h-full bg-black" />
            <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-2 bg-black/70 backdrop-blur px-2.5 py-1 rounded-full border border-white/15">
              <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
              <span className="text-[11px] font-black text-white">LIVE</span>
              <span className="text-[10px] text-white/70 hidden sm:inline">رویا HD</span>
            </div>
            {/* Quality inside player */}
            <div className="absolute bottom-12 right-3 flex flex-col items-end gap-2">
              {showQuality && (
                <div className="bg-[#0B3D91] rounded-xl border-2 border-white/20 shadow-xl overflow-hidden min-w-[140px]">
                  {[
                    {label:'خودکار ✦', sub:'Auto', idx:-1},
                    {label:'720p', sub:'HD', idx:0},
                    {label:'480p', sub:'SD', idx:1},
                    {label:'240p', sub:'Low', idx:2},
                  ].map(q=>(
                    <button key={q.label} onClick={()=>{ setQuality(q.idx); setShowQuality(false); }} className={`w-full flex items-center justify-between px-3 py-2 text-right hover:bg-white/10 transition ${currentLevel===q.idx ? 'bg-white text-[#0B3D91]' : 'text-white'}`}>
                      <span className="text-xs font-black">{q.label}</span>
                      <span className={`text-[10px] ${currentLevel===q.idx ? 'text-[#0B3D91]/60' : 'text-white/50'}`}>{q.sub}</span>
                      {currentLevel===q.idx && <span className="mr-1 text-[#0B3D91]">✓</span>}
                    </button>
                  ))}
                </div>
              )}
              <button onClick={()=>setShowQuality(v=>!v)} className="bg-black/70 backdrop-blur border border-white/20 text-white text-xs font-black px-3 py-1.5 rounded-full flex items-center gap-1.5 hover:bg-black/90 transition">
                <span className="w-4 h-4 rounded bg-white/20 flex items-center justify-center text-[10px]">⚙</span>
                {currentLevel===-1 ? 'خودکار' : ['720p','480p','240p'][currentLevel]}
              </button>
            </div>
          </div>

          {/* info below — minimal */}
          <div className="mt-3 bg-white/5 rounded-xl px-3 py-2 flex items-center gap-2 border border-white/10">
            <img src={ROOYA_LOGO} alt="رویا" className="w-7 h-7 rounded-lg bg-white p-1 object-contain" />
            <p className="text-xs font-bold text-white/80">شبکه رویا — کیفیت داخل پلیر قابل تغییر است (پیش‌فرض: خودکار)</p>
            <span className="mr-auto text-[10px] text-white/40">ABR • HLS</span>
          </div>
        </div>
      </div>
    </div>
  );
};

const HomePage: React.FC<{onNavigate: (route: string) => void; currentUser: RegisteredUser | null}> = ({onNavigate, currentUser}) => {
  const userRole = currentUser?.role;
  const steps = [
    { n: '۰۱', title: 'وارد شو', desc: 'با شماره دانشجویی — ۳۰ ثانیه، تمام', color: '#FF4D2E', bg: '#FFF0EC' },
    { n: '۰۲', title: 'انتخاب کن', desc: 'دوربین، نور، صدا — با چک تداخل هوشمند', color: '#0B3D91', bg: '#EDF2FF' },
    { n: '۰۳', title: 'تحویل بگیر', desc: 'تعهدنامه را امضا کن و بزن بیرون بکش!', color: '#FFC400', bg: '#FFF8E1' },
  ];
  const gear = [
    { img: '/img/real-cam-sony-a7.jpg', name: 'سونی A7', tag: 'دوربین', color: '#FF4D2E', eqId: 'cam-sony-a7' },
    { img: '/img/real-mic-lark-m2.png', name: 'هالی‌لند Lark M2', tag: 'صدا', color: '#0B3D91', eqId: 'mic-lark-m2' },
    { img: '/img/real-light-nanlite-fs60b.jpg', name: 'نانلایت FS-60B', tag: 'نور', color: '#FFC400', white: true, eqId: 'light-nanlite-fs60b' },
  ];
  return (
  <div className="space-y-0 -mx-4 md:-mx-6 lg:-mx-8 -mt-6 md:-mt-8 bg-[#FDF8F2]">
    {/* HERO — Tubik Crew collage style */}
    <section className="relative overflow-hidden bg-[#FFF6EC] h-[78vh] min-h-[560px] md:min-h-[620px] lg:min-h-[680px] flex items-center justify-center">
      <img src="/img/hero-crew-fa.png" alt="دانشجویان در استودیو تولید" className="absolute inset-0 w-full h-full object-cover object-center" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#FFF6EC]/60 via-transparent to-[#FDF8F2] pointer-events-none"></div>
      <div className="relative z-10 flex flex-col items-center justify-center w-full px-4 py-14 text-center">
        <h1 className="text-[36px] sm:text-[48px] md:text-[68px] lg:text-[84px] font-black leading-[0.98] text-[#0B3D91] drop-shadow-[3px_3px_0_rgba(255,255,255,1)] -translate-y-6 md:-translate-y-10">
          تجهیزات حرفه‌ای،<br/>
          <span className="inline-block bg-[#FFC400] px-3 sm:px-4 rounded-xl -rotate-1 shadow-[5px_5px_0_rgba(11,61,145,1)] mt-2">بگیر و بساز!</span>
        </h1>
        <p className="mt-5 text-[14px] sm:text-[15px] md:text-[17px] text-[#0B3D91]/90 font-bold max-w-xl leading-relaxed drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]">
          همه‌چیز آماده‌ی پروژه‌ی بعدیه. رزرو در <span dir="ltr" className="inline-flex items-center gap-1.5"><span className="relative inline-flex items-center justify-center group/whistle cursor-pointer select-none"><img src="/img/whistle.png" alt="سوت" className="w-[1.8em] h-[1.8em] object-contain drop-shadow-sm transition-all duration-300 ease-out group-hover/whistle:-translate-y-1.5 group-hover/whistle:scale-[1.28] group-hover/whistle:rotate-[-10deg]" style={{filter:'drop-shadow(1px 1px 2px rgba(0,0,0,0.25))'}} /><span className="absolute -top-2 -right-1 text-[8px] font-black text-[#FF4D2E] opacity-0 -translate-y-0 group-hover/whistle:opacity-70 group-hover/whistle:-translate-y-2 transition-all duration-300 delay-[0ms] pointer-events-none">♪</span><span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[7px] font-black text-[#0B3D91] opacity-0 group-hover/whistle:opacity-60 group-hover/whistle:-translate-y-2.5 transition-all duration-300 delay-[80ms] pointer-events-none">♪</span><span className="absolute -top-2 -left-1 text-[8px] font-black text-[#FFC400] opacity-0 group-hover/whistle:opacity-60 group-hover/whistle:-translate-y-2 transition-all duration-300 delay-[160ms] pointer-events-none">♪</span></span><span className="leading-none font-black text-[#FF4D2E] text-[1.9em] translate-y-[1px]">۳</span></span>، تحویل همان روز.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-3 w-full sm:w-auto max-w-xs sm:max-w-none">
          <button onClick={() => onNavigate(ROUTES.EQUIPMENT_LIST)} className="bg-[#0B3D91] text-white inline-flex items-center justify-center gap-2 text-[15px] font-black px-7 py-3.5 rounded-2xl shadow-[5px_5px_0_rgba(252,196,0,1)] hover:shadow-[3px_3px_0_rgba(252,196,0,1)] hover:translate-x-[2px] hover:translate-y-[2px] transition-all min-h-[50px] w-full sm:w-auto">
            <ListIcon className="w-5 h-5"/> بزن ببین چی داریم
          </button>
          {userRole === UserRole.Student ? (
            <button onClick={() => onNavigate(ROUTES.STUDENT_REQUEST)} className="bg-white text-[#FF4D2E] border-[3px] border-[#FF4D2E] inline-flex items-center justify-center gap-2 text-[15px] font-black px-7 py-3.5 rounded-2xl shadow-[5px_5px_0_rgba(255,77,46,0.25)] hover:bg-[#FF4D2E] hover:text-white transition-all min-h-[50px] w-full sm:w-auto">
              <PlusCircleIcon className="w-5 h-5"/> ثبت درخواست
            </button>
          ) : !currentUser ? (
            <button onClick={() => onNavigate(ROUTES.LOGIN)} className="bg-white text-[#FF4D2E] border-[3px] border-[#FF4D2E] inline-flex items-center justify-center gap-2 text-[15px] font-black px-7 py-3.5 rounded-2xl shadow-[5px_5px_0_rgba(255,77,46,0.25)] hover:bg-[#FF4D2E] hover:text-white transition-all min-h-[50px] w-full sm:w-auto">
              <LoginIcon className="w-5 h-5"/> ورود به سامانه
            </button>
          ) : null}
        </div>
        <button onClick={()=>onNavigate(ROUTES.LIVE)} className="mt-4 inline-flex items-center gap-2 bg-black text-white text-xs md:text-sm font-black px-5 py-2.5 rounded-full border-2 border-white shadow-[4px_4px_0_rgba(11,61,145,1)] hover:bg-[#C1272D] hover:shadow-[2px_2px_0_rgba(11,61,145,1)] hover:translate-x-[2px] hover:translate-y-[2px] transition-all"><span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span> پخش زنده شبکه رویا <span className="bg-white text-black text-[10px] px-1.5 py-0.5 rounded-full">LIVE</span> 📺</button>
        <div className="inline-flex items-center gap-2 bg-white rounded-2xl px-4 py-2.5 shadow-[4px_4px_0_rgba(11,61,145,1)] -rotate-1 w-fit mt-4">
          <img src="/tolid.png" alt="" className="w-5 h-5 object-contain" />
          <span className="text-xs md:text-sm font-bold text-[#FF4D2E]">تولید دانشجویی</span>
          <span className="text-[#0B3D91]/40">×</span>
          <img src="/img/rooya-logo.png" alt="" className="h-6 w-auto object-contain" />
          <span className="text-xs md:text-sm font-bold text-[#0B3D91]">شبکه رویا</span>
        </div>
      </div>
    </section>
    {/* marquee strip */}
    <div className="relative bg-[#0B3D91] py-3 overflow-hidden -rotate-1 scale-[1.02] shadow-lg z-10 group" dir="ltr">
      <div className="flex w-max animate-[marquee_24s_linear_infinite] group-hover:[animation-play-state:paused] text-white font-black text-sm md:text-base whitespace-nowrap">
        {[0,1,2,3].map(i => (
          <span key={i} className="flex items-center gap-6 px-3 shrink-0">
            {['دوربین سینمایی','میکروفون حرفه‌ای','نور استودیو','سه‌پایه','رکوردر','لنز'].map((t,j) => (
              <span key={j} className="flex items-center gap-6">
                <span className="shrink-0">{t}</span>
                <span className="text-[#FFC400]">✦</span>
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>

    {/* GEAR SHOWCASE — sticker cards */}
    <section className="py-14 md:py-20 bg-[#FDF8F2]">
      <div className="container mx-auto px-4">
        <div className="flex items-end justify-between mb-8 flex-wrap gap-3">
          <div>
            <p className="text-[11px] tracking-[0.2em] font-black text-[#FF4D2E] mb-1">— عروسک‌های استودیو</p>
            <h3 className="text-[30px] md:text-[44px] font-black text-[#0B3D91] leading-none">تجهیزات منتخب</h3>
          </div>
          <button onClick={() => onNavigate(ROUTES.EQUIPMENT_LIST)} className="bg-white text-[#0B3D91] font-black text-sm px-5 py-2.5 rounded-xl border-2 border-[#0B3D91] shadow-[4px_4px_0_rgba(11,61,145,1)] hover:shadow-[2px_2px_0_rgba(11,61,145,1)] hover:translate-x-[2px] hover:translate-y-[2px] transition-all">همه ←</button>
        </div>
        <div className="grid md:grid-cols-3 gap-6 md:gap-8">
          {gear.map((g, i) => (
            <div key={i} onClick={() => onNavigate(equipmentDetailRoute(g.eqId))} role="link" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' && onNavigate) onNavigate(equipmentDetailRoute(g.eqId)); }} className={`group relative bg-white rounded-3xl p-4 border-[3px] border-[#0B3D91] shadow-[8px_8px_0_rgba(11,61,145,1)] hover:shadow-[4px_4px_0_rgba(11,61,145,1)] hover:translate-x-[4px] hover:translate-y-[4px] transition-all cursor-pointer ${i===1 ? 'md:rotate-1' : i===2 ? 'md:-rotate-1' : ''}`}>
              <span className={`absolute -top-3 -right-3 z-10 ${g.white ? 'text-[#0B3D91]' : 'text-white'} font-black text-xs px-3 py-1.5 rounded-full border-2 border-[#0B3D91] rotate-6 shadow-sm`} style={{ background: g.color }}>{g.tag}</span>
              {/* uniform frame — auto-fit image inside */}
              <div className="relative aspect-[4/3] w-full rounded-2xl border-2 border-[#0B3D91]/10 bg-gradient-to-br from-[#FFF2E5] to-[#EAF1FF] overflow-hidden flex items-center justify-center p-4">
                <img src={g.img} alt={g.name} className="w-full h-full object-contain drop-shadow-[0_6px_12px_rgba(11,61,145,0.15)] group-hover:scale-105 transition duration-500" />
                <svg className="absolute -bottom-5 -right-5 w-20 h-20 text-[#0B3D91]/5 pointer-events-none" viewBox="0 0 100 100" fill="none"><circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="8"/></svg>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <p className="font-black text-[#0B3D91] text-lg leading-none">{g.name}</p>
                <span className="text-[11px] font-black text-[#FF4D2E]">جزئیات ←</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>

    {/* STEPS — comic panel style */}
    <section className="pb-14 md:pb-20 bg-[#FDF8F2]">
      <div className="container mx-auto px-4">
        <div className="text-center mb-10">
          <p className="text-[11px] tracking-[0.2em] font-black text-[#0B3D91]/60 mb-1">— مثل بازی مرحله‌ای</p>
          <h3 className="text-[30px] md:text-[44px] font-black text-[#0B3D91] leading-none">سه قدم تا قاب بعدیت</h3>
        </div>
        <div className="grid md:grid-cols-3 gap-6 md:gap-8">
          {steps.map((s, i) => (
            <div key={i} className="relative group">
              <div className="bg-white rounded-3xl border-[3px] border-[#0B3D91] p-6 h-full shadow-[8px_8px_0_rgba(11,61,145,0.15)] group-hover:shadow-[8px_8px_0_rgba(11,61,145,0.3)] transition-all" style={{ transform: `rotate(${i===1 ? 1 : i===2 ? -1 : 0}deg)` }}>
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center font-black text-xl border-[3px] border-[#0B3D91] shadow-[3px_3px_0_rgba(11,61,145,1)]" style={{ background: s.color, color: i===2 ? '#0B3D91' : '#fff' }}>{s.n}</div>
                <h4 className="font-black text-[#0B3D91] text-xl mt-4">{s.title}</h4>
                <p className="text-sm text-gray-600 mt-2 leading-relaxed">{s.desc}</p>
              </div>
              {i < 2 && (
                <svg className="hidden md:block absolute top-1/2 -left-7 w-10 h-10 text-[#0B3D91] z-10" viewBox="0 0 40 40" fill="none"><path d="M5 20 Q20 5 35 20 M28 12 L35 20 L28 28" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></svg>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>

    {/* CTA — big yellow banner */}
    <section className="px-4 pb-16 bg-[#FDF8F2]">
      <div className="container mx-auto">
        <div className="relative overflow-hidden bg-[#FFC400] rounded-[28px] border-[3px] border-[#0B3D91] shadow-[10px_10px_0_rgba(11,61,145,1)] p-8 md:p-12 text-center">
          <svg className="absolute -top-6 -right-6 w-32 h-32 text-[#0B3D91]/10" viewBox="0 0 100 100" fill="none"><circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="6" strokeDasharray="15 10"/></svg>
          <svg className="absolute -bottom-8 -left-8 w-40 h-40 text-white/40" viewBox="0 0 100 100" fill="none"><path d="M10 90 Q30 20 90 10" stroke="currentColor" strokeWidth="8" strokeLinecap="round"/></svg>
          <h3 className="text-[28px] md:text-[40px] font-black text-[#0B3D91] leading-tight">پروژه بعدیت داره منتظر می‌مونه!</h3>
          <p className="text-sm md:text-base text-[#0B3D91]/70 mt-2 font-medium">همین الان وارد شو — تجهیزتو رزرو کن و شروع کن به ساختن</p>
          {!currentUser ? (
            <button onClick={() => onNavigate(ROUTES.LOGIN)} className="mt-6 bg-[#0B3D91] text-white text-[15px] font-black px-10 py-4 rounded-2xl shadow-[6px_6px_0_rgba(255,255,255,0.4)] hover:scale-[1.03] transition min-h-[52px] inline-flex items-center gap-2">
              <LoginIcon className="w-5 h-5"/> شروع کن — رایگان
            </button>
          ) : userRole === UserRole.Student ? (
            <button onClick={() => onNavigate(ROUTES.STUDENT_REQUEST)} className="mt-6 bg-[#0B3D91] text-white text-[15px] font-black px-10 py-4 rounded-2xl shadow-[6px_6px_0_rgba(255,255,255,0.4)] hover:scale-[1.03] transition min-h-[52px] inline-flex items-center gap-2">
              <PlusCircleIcon className="w-5 h-5"/> ثبت درخواست جدید
            </button>
          ) : (
            <button onClick={() => onNavigate(ROUTES.EQUIPMENT_LIST)} className="mt-6 bg-[#0B3D91] text-white text-[15px] font-black px-10 py-4 rounded-2xl shadow-[6px_6px_0_rgba(255,255,255,0.4)] hover:scale-[1.03] transition min-h-[52px] inline-flex items-center gap-2">
              <ListIcon className="w-5 h-5"/> دیدن تجهیزات
            </button>
          )}
        </div>
      </div>
    </section>
  </div>
);
};
const LoginPage: React.FC<{ onLogin: (studentId: string, password: string) => Promise<boolean>; onNavigate: (route: string) => void }> = ({ onLogin, onNavigate }) => {
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {

    setError('');
    if (!studentId || !password) {
      setError('لطفاً شماره دانشجویی و رمز عبور را وارد کنید.');
      return;
    }
    setIsSubmitting(true);
    try {
      const success = await onLogin(studentId, password);
      if (!success) {
        setError(UI_TEXTS.loginFailed);
      }
    } catch {
      setError('خطا در برقراری ارتباط با سرور. لطفاً دوباره تلاش کنید.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
  <div className="max-w-md mx-auto mt-6 bg-white p-6 md:p-7 rounded-xl shadow-sm border border-gray-100">
    <h2 className="text-2xl font-bold text-irib-blue text-center mb-8">{UI_TEXTS.loginPrompt}</h2>
    <div className="space-y-4">
      <div>
        <label htmlFor="loginStudentId" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.studentNumber}</label>
        <input id="loginStudentId" type="text" value={studentId} onChange={e => setStudentId(e.target.value)} className="form-input" placeholder="شماره دانشجویی خود را وارد کنید" autoComplete="username" />
      </div>
      <div>
        <label htmlFor="loginPassword" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.password}</label>
        <input id="loginPassword" type="password" value={password} onChange={e => setPassword(e.target.value)} className="form-input" placeholder="رمز عبور" autoComplete="current-password" />
      </div>
      {error && <p className="text-red-500 text-sm text-center">{error}</p>}
      <button type="button" onClick={handleSubmit} disabled={isSubmitting} className="w-full btn-primary font-semibold py-3 px-4 rounded-lg shadow-md hover:shadow-lg transition-shadow duration-300 flex items-center justify-center text-lg disabled:opacity-60">
        <LoginIcon className="w-6 h-6 ml-2" /> {isSubmitting ? 'در حال ورود...' : UI_TEXTS.loginButton}
      </button>
      <div className="text-center mt-4">
        <p className="text-sm text-gray-600">{UI_TEXTS.noAccountYet}</p>
        <button type="button" onClick={() => onNavigate(ROUTES.REGISTER)} className="text-irib-blue hover:text-blue-700 font-semibold text-sm mt-1">
          {UI_TEXTS.createAccount}
        </button>
      </div>
      <hr className="my-4" />
      <p className="text-xs text-gray-400 text-center">ادمین: admin / 123456</p>
    </div>
  </div>
  );
};

const RegisterPage: React.FC<{
  registeredUsers: RegisteredUser[];
  onRegister: (user: RegisteredUser) => void;
  onNavigate: (route: string) => void;
}> = ({ registeredUsers, onRegister, onNavigate }) => {
  const [formData, setFormData] = useState({
    fullName: '', studentId: '', password: '', confirmPassword: '',
    department: '', contactNumber: '', email: ''
  });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [step, setStep] = useState<number>(1);
  // KYC
  const [kycStudentCard, setKycStudentCard] = useState<File | null>(null);
  const [kycIdDocKind, setKycIdDocKind] = useState<'shenasnameh' | 'melli'>('melli');
  const [kycIdDoc, setKycIdDoc] = useState<File | null>(null);
  const [kycSentence, setKycSentence] = useState<{id:number,text:string} | null>(null);
  const [kycVideoBlob, setKycVideoBlob] = useState<Blob | null>(null);
  const [kycVideoUrl, setKycVideoUrl] = useState<string | null>(null);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const recordingTimerRef = React.useRef<number | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const validateStep = (s: number): string | null => {
    const { fullName, studentId, password, confirmPassword, department, contactNumber, email } = formData;
    if (s === 1) {
      if (!fullName || !studentId || !password || !confirmPassword) return 'لطفاً تمامی فیلدهای گام ۱ را پر کنید.';
      if (password !== confirmPassword) return 'رمز عبور و تکرار آن مطابقت ندارند.';
      if (password.length < 4) return 'رمز عبور باید حداقل ۴ کاراکتر باشد.';
      if (registeredUsers.some(u => u.studentId === studentId)) return UI_TEXTS.studentIdExists;
    }
    if (s === 2) {
      if (!department || !contactNumber || !email) return 'لطفاً رشته، شماره تماس و ایمیل را کامل کنید.';
    }
    if (s === 3) {
      if (!kycStudentCard) return 'تصویر کارت دانشجویی الزامی است.';
      if (!kycIdDoc) return 'مدرک شناسایی الزامی است.';
      if (!kycVideoBlob || !kycSentence) return 'ویدئوی احراز الزامی است. جمله را بخوانید و ضبط کنید.';
    }
    return null;
  };

  const nextStep = () => {
    const err = validateStep(step);
    if (err) { setError(err); return; }
    setError('');
    if (step === 3 && !kycSentence) {
      db.getKycSentence().then(s => {
        if (s) setKycSentence(s);
        else {
          const idx = Math.floor(Math.random() * KYC_SENTENCES.length);
          setKycSentence({ id: idx, text: KYC_SENTENCES[idx] });
        }
      });
    }
    setStep(prev => Math.min(4, prev + 1));
  };
  const prevStep = () => { setError(''); setStep(prev => Math.max(1, prev - 1)); };

  useEffect(() => {
    if (step === 3 && !kycSentence) {
      db.getKycSentence().then(s => {
        if (s) setKycSentence(s);
        else {
          const idx = Math.floor(Math.random() * KYC_SENTENCES.length);
          setKycSentence({ id: idx, text: KYC_SENTENCES[idx] });
        }
      });
    }
    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    };
  }, [step]);

  const filledSentence = kycSentence ? fillKycSentence(kycSentence.text, formData.fullName, formData.studentId) : '';

  useEffect(() => {
    return () => {
      if (kycVideoUrl) URL.revokeObjectURL(kycVideoUrl);
    };
  }, [kycVideoUrl]);

  const refreshSentence = async () => {
    const s = await db.getKycSentence();
    if (s) setKycSentence(s);
    else {
      const idx = Math.floor(Math.random() * KYC_SENTENCES.length);
      setKycSentence({ id: idx, text: KYC_SENTENCES[idx] });
    }
    setKycVideoBlob(null);
    if (kycVideoUrl) { URL.revokeObjectURL(kycVideoUrl); setKycVideoUrl(null); }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsCameraOn(true);
    } catch {
      setError('دوربین در دسترس نیست. مجوز دوربین را بررسی کنید.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setIsCameraOn(false);
    setIsRecording(false);
    setCountdown(null);
    setRecordingSeconds(0);
    if (recordingTimerRef.current) { window.clearInterval(recordingTimerRef.current); recordingTimerRef.current = null; }
    mediaRecorderRef.current = null;
  };

  const startRecording = () => {
    if (!streamRef.current || isRecording || countdown !== null) return;
    // 3-2-1 countdown then start
    setCountdown(3);
    let c = 3;
    const iv = window.setInterval(() => {
      c -= 1;
      if (c > 0) setCountdown(c);
      else {
        window.clearInterval(iv);
        setCountdown(null);
        actuallyStartRecording();
      }
    }, 700);
  };

  const actuallyStartRecording = () => {
    if (!streamRef.current) return;
    const cand = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'];
    const mime = cand.find(t => (window as any).MediaRecorder && (window as any).MediaRecorder.isTypeSupported && (window as any).MediaRecorder.isTypeSupported(t)) || 'video/webm';
    const mr = new MediaRecorder(streamRef.current, { mimeType: mime } as any);
    const chunks: BlobPart[] = [];
    mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    mr.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      setKycVideoBlob(blob);
      const url = URL.createObjectURL(blob);
      setKycVideoUrl(url);
      setIsRecording(false);
    };
    mr.start();
    mediaRecorderRef.current = mr;
    setIsRecording(true);
    setRecordingSeconds(0);
    recordingTimerRef.current = window.setInterval(() => setRecordingSeconds(s => s + 1), 1000) as unknown as number;
    setTimeout(() => {
      if (mr.state === 'recording') mr.stop();
    }, 10000);
  };

  const stopRecording = () => {
    if (recordingTimerRef.current) { window.clearInterval(recordingTimerRef.current); recordingTimerRef.current = null; }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleSubmit = async () => {
    const { fullName, studentId, password, confirmPassword, department, contactNumber, email } = formData;
    if (!fullName || !studentId || !password || !department || !contactNumber || !email) {
      setError('لطفاً تمامی فیلدها را پر کنید.');
      return;
    }
    if (password !== confirmPassword) {
      setError('رمز عبور و تکرار آن مطابقت ندارند.');
      return;
    }
    if (password.length < 4) {
      setError('رمز عبور باید حداقل ۴ کاراکتر باشد.');
      return;
    }
    if (registeredUsers.some(u => u.studentId === studentId)) {
      setError(UI_TEXTS.studentIdExists);
      return;
    }
    if (!kycStudentCard) { setError('تصویر کارت دانشجویی الزامی است.'); return; }
    if (!kycIdDoc) { setError('مدرک شناسایی (شناسنامه یا کارت ملی) الزامی است.'); return; }
    if (!kycVideoBlob || !kycSentence) { setError('ویدئوی احراز هویت الزامی است. جمله را بخوانید و ضبط کنید.'); return; }
    setIsSubmitting(true);
    setError('');
    const newUser: RegisteredUser = {
      id: `user_${Date.now()}`,
      fullName,
      studentId,
      password,
      department,
      contactNumber,
      email,
      role: UserRole.Student
    };
    // create user first
    const ok = await db.addUser(newUser);
    if (!ok) {
      setError(UI_TEXTS.studentIdExists);
      setIsSubmitting(false);
      return;
    }
    // login to get session for KYC upload (requires auth)
    const me = await db.findUser(studentId, password);
    if (!me) {
      setError('ثبت‌نام انجام شد اما ورود خودکار ناموفق بود. لطفاً وارد شوید و مدارک را تکمیل کنید.');
      onRegister(newUser);
      setIsSubmitting(false);
      return;
    }
    // upload KYC (now authenticated)
    const uploaded = await db.uploadKyc(studentId, {
      studentCard: kycStudentCard!,
      idDoc: kycIdDoc!,
      idDocKind: kycIdDocKind,
      video: kycVideoBlob!,
      sentenceId: kycSentence!.id
    });
    if (!uploaded) {
      setError('ثبت‌نام انجام شد اما آپلود مدارک احراز هویت ناموفق بود. از پنل خود دوباره تلاش کنید.');
      setIsSubmitting(false);
      return;
    }
    onRegister(newUser);
    setIsSubmitting(false);
  };

  const steps = [
    { title: 'حساب کاربری', desc: 'نام، شماره دانشجویی، رمز' },
    { title: 'اطلاعات تحصیلی', desc: 'رشته و تماس' },
    { title: 'احراز هویت', desc: 'مدارک و ویدئو' },
    { title: 'مرور و ثبت', desc: 'تأیید نهایی' },
  ];

  return (
    <div className="max-w-2xl mx-auto mt-6 bg-white p-6 md:p-8 rounded-xl shadow-xl">
      <h2 className="text-2xl font-bold text-irib-blue text-center mb-2">{UI_TEXTS.registerTitle}</h2>
      <p className="text-sm text-gray-600 text-center mb-6">{UI_TEXTS.registerPrompt}</p>

      {/* Stepper */}
      <div className="flex items-center justify-between mb-6">
        {steps.map((s, idx) => {
          const n = idx + 1;
          const active = step === n;
          const done = step > n;
          return (
            <div key={n} className="flex-1 flex items-center">
              <div className="flex flex-col items-center flex-1">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black border-2 ${done ? 'bg-green-500 border-green-500 text-white' : active ? 'bg-irib-blue border-irib-blue text-white' : 'bg-white border-gray-300 text-gray-400'}`}>
                  {done ? '✓' : n}
                </div>
                <p className={`text-[11px] mt-1 text-center leading-tight ${active ? 'text-irib-blue font-bold' : 'text-gray-500'}`}>{s.title}</p>
              </div>
              {n < steps.length && <div className={`flex-1 h-0.5 mx-1 ${step > n ? 'bg-green-500' : 'bg-gray-200'}`}></div>}
            </div>
          );
        })}
      </div>
      <div className="text-center mb-4">
        <span className="text-xs bg-gray-100 border border-gray-200 rounded-full px-3 py-1">گام {step} از {steps.length} — {steps[step-1].title}</span>
      </div>

      {step === 1 && (
        <div className="space-y-4 animate-[fadeIn_0.2s_ease]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputGroup label={UI_TEXTS.fullName} name="fullName" value={formData.fullName} onChange={handleChange} required placeholder="نام و نام خانوادگی" />
            <InputGroup label={UI_TEXTS.studentNumber} name="studentId" value={formData.studentId} onChange={handleChange} required placeholder="شماره دانشجویی" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputGroup label={UI_TEXTS.password} name="password" type="password" value={formData.password} onChange={handleChange} required placeholder="حداقل ۴ کاراکتر" />
            <InputGroup label="تکرار رمز عبور" name="confirmPassword" type="password" value={formData.confirmPassword} onChange={handleChange} required placeholder="تکرار رمز عبور" />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 animate-[fadeIn_0.2s_ease]">
          <div>
            <label htmlFor="regDepartment" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.department} <span className="text-red-500">*</span></label>
            <select id="regDepartment" name="department" value={formData.department} onChange={handleChange} required className="form-input">
              <option value="">انتخاب کنید...</option>
              {UI_TEXTS.departments.map(dep => <option key={dep} value={dep}>{dep}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputGroup label={UI_TEXTS.contactNumber} name="contactNumber" type="tel" value={formData.contactNumber} onChange={handleChange} required placeholder="0912XXXXXXX" />
            <InputGroup label={UI_TEXTS.email} name="email" type="email" value={formData.email} onChange={handleChange} required placeholder="example@irib.ac.ir" />
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4 animate-[fadeIn_0.2s_ease]">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">این بخش خصوصی است و فقط برای ادمین قابل مشاهده است. هر ۳ مورد الزامی است.</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.kycStudentCardLabel} <span className="text-red-500">*</span></label>
              <input type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={(e)=> setKycStudentCard(e.target.files?.[0] || null)} className="form-input w-full" />
              {kycStudentCard && <p className="text-xs text-green-600 mt-1">{kycStudentCard.name}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.kycIdDocKindLabel} <span className="text-red-500">*</span></label>
              <select value={kycIdDocKind} onChange={(e)=> setKycIdDocKind(e.target.value as any)} className="form-input">
                <option value="melli">{UI_TEXTS.kycIdDocKindMelli}</option>
                <option value="shenasnameh">{UI_TEXTS.kycIdDocKindShenasnameh}</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.kycIdDocLabel} <span className="text-red-500">*</span></label>
              <input type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={(e)=> setKycIdDoc(e.target.files?.[0] || null)} className="form-input w-full" />
              {kycIdDoc && <p className="text-xs text-green-600 mt-1">{kycIdDoc.name}</p>}
            </div>
          </div>
          <div className="bg-[#070F2B] rounded-2xl overflow-hidden border-2 border-[#1E3A5F] shadow-xl">
            <div className="bg-gradient-to-r from-[#0B3D91] to-[#1E3A5F] px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
                <span className="text-white text-xs font-black">استودیو احراز هویت</span>
                <span className="hidden sm:inline text-white/60 text-[10px]">KYC Studio • خصوصی و امن</span>
              </div>
              <button type="button" onClick={refreshSentence} className="text-white/80 hover:text-white text-xs border border-white/20 rounded-full px-3 py-1">جمله دیگر ↻</button>
            </div>
            <div className="p-4 bg-gradient-to-b from-[#0B1A2E] to-black">
              {kycSentence && (
                <div className="bg-white rounded-xl p-3 text-center mb-4 border-2 border-[#FFC400] shadow-[0_4px_12px_rgba(0,0,0,0.3)]">
                  <p className="text-[10px] tracking-widest font-black text-[#0B3D91]/60">جمله احراز • بلند و واضح بخوانید</p>
                  <p className="text-lg font-black text-[#0B3D91] leading-relaxed mt-1">«{filledSentence}»</p>
                  <p className="text-[11px] text-gray-500 mt-1">شماره جمله: {kycSentence.id+1} از ۶ • نام و شماره شما به‌صورت خودکار جای‌گذاری شده</p>
                </div>
              )}
              <div className="relative bg-black rounded-xl overflow-hidden aspect-video border-2 border-white/10 shadow-[inset_0_0_40px_rgba(0,0,0,0.8)]">
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-[42%] aspect-[3/4] border-2 border-white/20 rounded-[50%] shadow-[0_0_0_2000px_rgba(0,0,0,0.25)]"></div>
                </div>
                {!isCameraOn && !kycVideoUrl && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
                    <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center mb-3">
                      <svg className="w-8 h-8 text-white/70" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                    </div>
                    <p className="text-white text-sm font-bold">دوربین خاموش است</p>
                    <p className="text-white/60 text-xs mt-1">چهره خود را داخل بیضی قرار دهید</p>
                  </div>
                )}
                {countdown !== null && (
                  <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center">
                    <p className="text-white/70 text-sm mb-2">آماده باشید</p>
                    <p className="text-white text-7xl font-black animate-[ping_0.7s_ease]">{countdown}</p>
                  </div>
                )}
                {isRecording && (
                  <div className="absolute top-3 left-3 bg-red-500 text-white text-xs font-black px-3 py-1 rounded-full flex items-center gap-2 animate-pulse">
                    <span className="w-2 h-2 bg-white rounded-full"></span> REC {recordingSeconds}s / 10s
                  </div>
                )}
                {isRecording && (
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                    <div className="h-full bg-red-500 transition-all duration-1000" style={{width: `${(recordingSeconds/10)*100}%`}}></div>
                  </div>
                )}
                {kycVideoUrl && !isCameraOn && (
                  <video src={kycVideoUrl} controls className="absolute inset-0 w-full h-full object-cover bg-black scale-x-[-1]" />
                )}
                <div className="absolute top-3 right-3 bg-black/60 backdrop-blur px-2.5 py-1 rounded-full border border-white/20 text-white text-[10px] font-bold">
                  {kycVideoBlob ? 'ویدئو آماده ✓' : '۱۰ ثانیه • HD'}
                </div>
              </div>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
              {!isCameraOn ? (
                <button type="button" onClick={startCamera} className="bg-white text-[#0B3D91] text-sm font-black px-6 py-3 rounded-full shadow-lg hover:bg-gray-100 flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-[#0B3D91] text-white flex items-center justify-center text-xs">◉</span> روشن کردن دوربین
                </button>
              ) : countdown !== null ? (
                <button type="button" disabled className="bg-white/20 text-white text-sm font-bold px-6 py-3 rounded-full">شمارش معکوس...</button>
              ) : isRecording ? (
                <button type="button" onClick={stopRecording} className="bg-red-500 hover:bg-red-600 text-white text-sm font-black px-6 py-3 rounded-full flex items-center gap-2 shadow-lg">
                  <span className="w-3 h-3 bg-white rounded-sm"></span> توقف ضبط
                </button>
              ) : kycVideoBlob ? (
                <>
                  <button type="button" onClick={()=>{ setKycVideoBlob(null); if(kycVideoUrl){URL.revokeObjectURL(kycVideoUrl); setKycVideoUrl(null);} }} className="bg-white/10 hover:bg-white/20 text-white text-sm font-bold px-5 py-2.5 rounded-full border border-white/20">ضبط مجدد</button>
                  <span className="text-white/60 text-xs">ویدئو آماده ✓ {Math.round(kycVideoBlob.size/1024)} KB</span>
                </>
              ) : (
                <button type="button" onClick={startRecording} className="bg-red-500 hover:bg-red-600 text-white text-sm font-black px-8 py-3 rounded-full flex items-center gap-2 shadow-[0_0_20px_rgba(239,68,68,0.5)]">
                  <span className="w-3 h-3 bg-white rounded-full animate-pulse"></span> شروع ضبط
                </button>
              )}
              {isCameraOn && !isRecording && countdown === null && !kycVideoBlob && (
                <button type="button" onClick={stopCamera} className="bg-white/10 hover:bg-white/20 text-white text-xs px-4 py-2 rounded-full border border-white/20">خاموش کردن</button>
              )}
            </div>
            </div>
          </div>
        </div>
        )}

      {step === 4 && (
        <div className="space-y-4 animate-[fadeIn_0.2s_ease]">
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 space-y-2 text-sm">
            <p className="font-bold text-irib-blue">مرور اطلاعات</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <span className="text-gray-500">نام:</span><span className="font-semibold">{formData.fullName}</span>
              <span className="text-gray-500">شماره دانشجویی:</span><span className="font-mono">{formData.studentId}</span>
              <span className="text-gray-500">رشته:</span><span>{formData.department}</span>
              <span className="text-gray-500">تماس:</span><span>{formData.contactNumber}</span>
              <span className="text-gray-500">ایمیل:</span><span className="truncate">{formData.email}</span>
              <span className="text-gray-500">کارت دانشجویی:</span><span className="text-green-600 truncate">{kycStudentCard?.name || '—'}</span>
              <span className="text-gray-500">مدرک شناسایی:</span><span className="text-green-600 truncate">{kycIdDoc?.name || '—'} ({kycIdDocKind === 'melli' ? 'کارت ملی' : 'شناسنامه'})</span>
              <span className="text-gray-500">جمله:</span><span className="font-bold">«{kycSentence ? fillKycSentence(kycSentence.text, formData.fullName, formData.studentId) : '—'}»</span>
              <span className="text-gray-500">ویدئو:</span><span className="text-green-600">{kycVideoBlob ? `${Math.round(kycVideoBlob.size/1024)} KB ✓` : '—'}</span>
            </div>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" required className="mt-1" />
            <span>صحت اطلاعات فوق را تأیید می‌کنم و می‌دانم مدارک به‌صورت خصوصی فقط برای ادمین قابل مشاهده است.</span>
          </label>
        </div>
      )}

      {error && <p className="text-red-500 text-sm text-center mt-4">{error}</p>}

      <div className="flex gap-3 mt-6">
        {step > 1 && (
          <button type="button" onClick={prevStep} className="flex-1 bg-white border border-gray-300 text-gray-700 font-bold py-3 rounded-lg hover:bg-gray-50">قبلی</button>
        )}
        {step < 4 ? (
          <button type="button" onClick={nextStep} className="flex-1 btn-primary font-bold py-3 rounded-lg">بعدی ←</button>
        ) : (
          <button type="button" onClick={handleSubmit} disabled={isSubmitting} className="flex-1 btn-primary font-bold py-3 rounded-lg disabled:opacity-50">
            {isSubmitting ? 'در حال ثبت...' : UI_TEXTS.registerButton}
          </button>
        )}
      </div>

      <div className="text-center mt-4">
        <p className="text-sm text-gray-600">{UI_TEXTS.alreadyHaveAccount}</p>
        <button type="button" onClick={() => onNavigate(ROUTES.LOGIN)} className="text-irib-blue hover:text-blue-700 font-semibold text-sm mt-1">
          {UI_TEXTS.loginButton}
        </button>
      </div>
    </div>
  );
};

const EquipmentCard: React.FC<{ item: Equipment, isRentedToCurrentUser?: boolean, onNavigate?: (route: string) => void }> = ({ item, isRentedToCurrentUser, onNavigate }) => {
  const getStatusColor = () => {
    switch (item.status) {
      case EquipmentStatus.Available: return 'bg-green-100 text-green-700 border-green-300';
      case EquipmentStatus.Rented: return 'bg-red-100 text-red-700 border-red-300';
      case EquipmentStatus.Maintenance: return 'bg-yellow-100 text-yellow-700 border-yellow-300';
      default: return 'bg-gray-100 text-gray-700 border-gray-300';
    }
  };

  return (
    <div onClick={() => onNavigate && onNavigate(equipmentDetailRoute(item.id))} className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden flex flex-col group hover:shadow-md transition-shadow cursor-pointer" role="link" tabIndex={0} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && onNavigate) { e.preventDefault(); onNavigate(equipmentDetailRoute(item.id)); } }}>
      <div className="overflow-hidden">
        <img src={item.imageUrl || `https://via.placeholder.com/300x200?text=${encodeURIComponent(item.name)}`} alt={item.name} className="w-full h-48 object-cover group-hover:scale-[1.02] transition-transform duration-300"/>
      </div>
      <div className="p-4 flex flex-col flex-grow gap-2">
        <h3 className="text-[15px] font-semibold text-irib-blue leading-snug line-clamp-2 group-hover:underline">{item.name}</h3>
        <p className="text-xs text-gray-500"><span className="font-medium text-gray-600">{UI_TEXTS.equipmentType}:</span> {item.type} <span className="text-gray-300 mx-1">·</span> {item.brand} {item.model && `· ${item.model}`}</p>
        <p className="text-xs text-gray-500 leading-relaxed line-clamp-2 flex-grow">{item.description}</p>
        <div className="mt-auto pt-3 flex items-center justify-between">
          <span className={`px-3 py-1 text-xs font-semibold rounded-full ${getStatusColor()} border`}>
            {item.status}
            {isRentedToCurrentUser && item.status === EquipmentStatus.Rented && " (توسط شما)"}
          </span>
          <span className="text-xs font-semibold text-irib-blue">{UI_TEXTS.viewDetails} ←</span>
        </div>
    </div>
  </div>
);
};

const EquipmentDetailPage: React.FC<{
  item: Equipment | undefined;
  equipment: Equipment[];
  rentalRequests: RentalRequest[];
  currentUser: RegisteredUser | null;
  onNavigate: (route: string) => void;
}> = ({ item, equipment, rentalRequests, currentUser, onNavigate }) => {
  if (!item) {
    return (
      <div className="bg-white p-10 rounded-xl shadow-sm border border-gray-100 text-center">
        <p className="text-gray-500 mb-6">{UI_TEXTS.equipmentNotFound}</p>
        <button onClick={() => onNavigate(ROUTES.EQUIPMENT_LIST)} className="btn-primary px-6 py-2.5 rounded-lg font-semibold">{UI_TEXTS.backToEquipmentList}</button>
      </div>
    );
  }
  const statusColor = item.status === EquipmentStatus.Available
    ? 'bg-green-100 text-green-700 border-green-300'
    : item.status === EquipmentStatus.Rented
    ? 'bg-red-100 text-red-700 border-red-300'
    : 'bg-yellow-100 text-yellow-700 border-yellow-300';
  const rentalCount = rentalRequests.filter(r => r.requestedEquipment.some(e => e.id === item.id)).length;
  const related = equipment.filter(e => e.id !== item.id && e.type === item.type).slice(0, 4);
  const specs: Array<[string, string]> = [
    [UI_TEXTS.equipmentType, item.type],
    [UI_TEXTS.brand, item.brand || '-'],
    [UI_TEXTS.model, item.model || '-'],
    [UI_TEXTS.assetNumber, item.assetNumber || '-'],
    [UI_TEXTS.status, item.status],
    [UI_TEXTS.rentalCountLabel, Number(rentalCount).toLocaleString('fa-IR')],
  ];
  return (
    <div className="space-y-6">
      <nav className="flex items-center gap-2 text-sm text-gray-500">
        <button onClick={() => onNavigate(ROUTES.EQUIPMENT_LIST)} className="hover:text-irib-blue transition">{UI_TEXTS.equipmentListTitle}</button>
        <span>/</span>
        <span className="text-irib-blue font-semibold truncate">{item.name}</span>
      </nav>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className="relative bg-gray-50 min-h-[280px]">
            <img src={item.imageUrl || `https://via.placeholder.com/600x400?text=${encodeURIComponent(item.name)}`} alt={item.name} className="w-full h-full max-h-[420px] object-cover" />
            <span className={`absolute top-4 right-4 px-3 py-1 text-xs font-semibold rounded-full border ${statusColor}`}>{item.status}</span>
          </div>
          <div className="p-6 md:p-8 flex flex-col gap-4">
            <div>
              <p className="text-xs font-bold text-irib-blue/60 mb-1">{UI_TEXTS.equipmentDetailTitle}</p>
              <h1 className="text-2xl font-bold text-irib-blue leading-snug">{item.name}</h1>
            </div>
            {item.description && <p className="text-sm text-gray-600 leading-relaxed">{item.description}</p>}
            <dl className="divide-y divide-gray-100 border-y border-gray-100">
              {specs.map(([k, v]) => (
                <div key={k} className="flex items-center justify-between py-2.5 text-sm">
                  <dt className="text-gray-500">{k}</dt>
                  <dd className="font-semibold text-gray-800">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-3 mt-auto pt-2">
              {currentUser && currentUser.role === UserRole.Student ? (
                <button onClick={() => onNavigate(ROUTES.STUDENT_REQUEST)} className="btn-primary px-6 py-3 rounded-lg font-bold flex items-center gap-2"><PlusCircleIcon className="w-5 h-5" /> {UI_TEXTS.requestThisEquipment}</button>
              ) : !currentUser ? (
                <button onClick={() => onNavigate(ROUTES.LOGIN)} className="btn-primary px-6 py-3 rounded-lg font-bold flex items-center gap-2"><LoginIcon className="w-5 h-5" /> {UI_TEXTS.loginToRequest}</button>
              ) : null}
              <button onClick={() => onNavigate(ROUTES.EQUIPMENT_LIST)} className="px-6 py-3 rounded-lg font-semibold border border-gray-300 text-gray-700 hover:bg-gray-50 transition">{UI_TEXTS.backToEquipmentList}</button>
            </div>
          </div>
        </div>
      </div>
      {related.length > 0 && (
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-lg font-bold text-irib-blue mb-4">{UI_TEXTS.relatedEquipment}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {related.map(rel => (
              <button key={rel.id} onClick={() => onNavigate(equipmentDetailRoute(rel.id))} className="text-right bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden hover:shadow-md transition-shadow group">
                <div className="overflow-hidden">
                  <img src={rel.imageUrl || `https://via.placeholder.com/300x200?text=${encodeURIComponent(rel.name)}`} alt={rel.name} className="w-full h-32 object-cover group-hover:scale-[1.03] transition-transform duration-300" />
                </div>
                <div className="p-3">
                  <p className="text-sm font-semibold text-irib-blue line-clamp-1">{rel.name}</p>
                  <p className="text-xs text-gray-500 mt-1">{rel.brand} {rel.model}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const EquipmentListPage: React.FC<{ equipment: Equipment[], rentalRequests: RentalRequest[], onNavigate: (route: string) => void }> = ({ equipment, rentalRequests, onNavigate }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<EquipmentType | string>(UI_TEXTS.allTypes);
  const [selectedBrand, setSelectedBrand] = useState<string>(UI_TEXTS.allBrands);
  const [selectedStatus, setSelectedStatus] = useState<EquipmentStatus | string>(UI_TEXTS.allStatuses);

  const uniqueTypes = useMemo(() => [UI_TEXTS.allTypes, ...Array.from(new Set(equipment.map(e => e.type)))], [equipment]);
  const uniqueBrands = useMemo(() => [UI_TEXTS.allBrands, ...Array.from(new Set(equipment.map(e => e.brand)))], [equipment]);
  const uniqueStatuses = useMemo(() => [UI_TEXTS.allStatuses, ...Object.values(EquipmentStatus)], []);

  const filteredEquipment = useMemo(() => {
    return equipment.filter(item => {
      const nameMatch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
      const typeMatch = selectedType === UI_TEXTS.allTypes || item.type === selectedType;
      const brandMatch = selectedBrand === UI_TEXTS.allBrands || item.brand === selectedBrand;
      const statusMatch = selectedStatus === UI_TEXTS.allStatuses || item.status === selectedStatus;
      return nameMatch && typeMatch && brandMatch && statusMatch;
    });
  }, [equipment, searchTerm, selectedType, selectedBrand, selectedStatus]);
  
  // This is a simplified check. In a real app, you'd check against the logged-in user's ID.
  const isEquipmentRentedByCurrentUser = (equipmentId: string): boolean => {
    return rentalRequests.some(req =>
        (req.studentId === "987654321" || req.studentId === "991234567") && // Placeholder for current user ID
        req.status === RequestStatus.Delivered &&
        req.requestedEquipment.some(eq => eq.id === equipmentId)
    );
  };


  return (
    <div className="bg-white p-6 md:p-7 rounded-xl shadow-sm border border-gray-100">
      <h2 className="text-[22px] font-bold text-irib-blue mb-5 leading-tight">{UI_TEXTS.equipmentListTitle}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-6">
        <div className="relative">
          <input
            type="text"
            placeholder={UI_TEXTS.searchPlaceholder}
            className="w-full p-3 border border-gray-300 rounded-lg focus:ring-irib-blue focus:border-irib-blue pr-10"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
          <SearchIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
        </div>
        <SelectFilter label={UI_TEXTS.filterByType} value={selectedType} onChange={setSelectedType} options={uniqueTypes} />
        <SelectFilter label={UI_TEXTS.filterByBrand} value={selectedBrand} onChange={setSelectedBrand} options={uniqueBrands} />
        <SelectFilter label={UI_TEXTS.filterByStatus} value={selectedStatus} onChange={setSelectedStatus} options={uniqueStatuses} />
      </div>

      {filteredEquipment.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5">
          {filteredEquipment.map(item => (
            <EquipmentCard key={item.id} item={item} isRentedToCurrentUser={isEquipmentRentedByCurrentUser(item.id)} onNavigate={onNavigate} />
          ))}
        </div>
      ) : (
        <p className="text-center text-gray-500 py-10">{UI_TEXTS.noEquipmentFound}</p>
      )}
    </div>
  );
};

const SelectFilter: React.FC<{label: string, value: string, onChange: (val: string) => void, options: string[]}> = ({label, value, onChange, options}) => (
  <div className="flex flex-col">
    <label htmlFor={label} className="mb-1 text-sm font-medium text-gray-700">{label}</label>
    <div className="relative">
      <select
        id={label}
        className="w-full p-3 border border-gray-300 rounded-lg appearance-none focus:ring-irib-blue focus:border-irib-blue pr-10 bg-white"
        value={value}
        onChange={e => onChange(e.target.value)}
      >
        {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
      </select>
      <ChevronDownIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
    </div>
  </div>
);


const RentalRequestForm: React.FC<{
  availableEquipment: Equipment[];
  allEquipment: Equipment[]; // For PDF generation
  rentalRequests: RentalRequest[];
  currentUser: RegisteredUser | null;
  onSubmit: (request: RentalRequest) => void;
  onShowMessage: (type: 'success' | 'error' | 'info', text: string) => void;
}> = ({ availableEquipment, allEquipment, rentalRequests, currentUser, onSubmit, onShowMessage }) => {
  const makeInitialFormData = (user: RegisteredUser | null): RentalRequest => ({
    id: '',
    studentName: user?.fullName || '',
    studentId: user?.studentId || '',
    department: user?.department || '',
    contactNumber: user?.contactNumber || '',
    email: user?.email || '',
    projectTitle: '', requestedEquipment: [], proposedStartDate: '', proposedEndDate: '',
    requestType: undefined, planCode: '', professorName: '', courseName: '', eventOrgName: '',
    supportingDocFile: null, supportingDocFileName: '', culturalApprovalFile: null, culturalApprovalFileName: '',
    commitmentLetterFile: null, commitmentLetterFileName: '', notesByStudent: '', status: RequestStatus.Pending, requestDate: '', history: []
  });
  const [formData, setFormData] = useState<RentalRequest>(() => makeInitialFormData(currentUser));
  const [selectedDateRange, setSelectedDateRange] = useState<AppDateRange>({ from: null, to: null });
  const [availableEquipmentForSelection, setAvailableEquipmentForSelection] = useState<Equipment[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (currentUser) {
      setFormData(prev => ({
        ...prev,
        studentName: currentUser.fullName || prev.studentName,
        studentId: currentUser.studentId || prev.studentId,
        department: currentUser.department || prev.department,
        contactNumber: currentUser.contactNumber || prev.contactNumber,
        email: currentUser.email || prev.email,
      }));
    }
  }, [currentUser?.studentId]);

  useEffect(() => {
    // Initially, all "Available" equipment are candidates. "Rented" ones are also listed to show conflicts.
    setAvailableEquipmentForSelection(availableEquipment);
  }, [availableEquipment]);


  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleDateChange = (range: DayRange | null) => {
    const appRange = fromDayRange(range);
    setSelectedDateRange(appRange);
    setFormData(prev => ({
      ...prev,
      proposedStartDate: appRange.from ? datePickerToIso(appRange.from) || '' : '',
      proposedEndDate: appRange.to ? datePickerToIso(appRange.to) || '' : '',
    }));
  };

  const handleEquipmentSelect = (equipmentId: string) => {
    const equipment = availableEquipment.find(e => e.id === equipmentId);
    if (!equipment) return;

    setFormData(prev => {
      const isSelected = prev.requestedEquipment.some(e => e.id === equipmentId);
      const newRequestedEquipment = isSelected
        ? prev.requestedEquipment.filter(e => e.id !== equipmentId)
        : [...prev.requestedEquipment, { id: equipment.id, name: equipment.name }];
      return { ...prev, requestedEquipment: newRequestedEquipment };
    });
  };
  
  const isEquipmentConflicting = useCallback((equipmentId: string, startDate?: string, endDate?: string): boolean => {
    if (!startDate || !endDate) return false;
    const start = new Date(startDate);
    const end = new Date(endDate);

    return rentalRequests.some(req =>
        (req.status === RequestStatus.Approved || req.status === RequestStatus.Delivered) && // Only consider active requests
        req.requestedEquipment.some(reqEq => reqEq.id === equipmentId) &&
        req.proposedStartDate && req.proposedEndDate &&
        (start < new Date(req.proposedEndDate) && end > new Date(req.proposedStartDate)) // Check for overlap
    );
  }, [rentalRequests]);
  
  useEffect(() => {
    const { proposedStartDate, proposedEndDate } = formData;
    if (proposedStartDate && proposedEndDate) {
        const anyConflict = formData.requestedEquipment.some(selEq => 
            isEquipmentConflicting(selEq.id, proposedStartDate, proposedEndDate)
        );
        if (anyConflict) {
            onShowMessage('info', UI_TEXTS.equipmentConflictWarning);
        }
    }
  }, [formData.requestedEquipment, formData.proposedStartDate, formData.proposedEndDate, isEquipmentConflicting]);


  const handleCommitmentFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setFormData(prev => ({ ...prev, commitmentLetterFile: file, commitmentLetterFileName: file.name }));
      onShowMessage('success', UI_TEXTS.uploadSuccessful);
    }
  };

  const handleSupportingDocUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setFormData(prev => ({ ...prev, supportingDocFile: file, supportingDocFileName: file.name }));
      onShowMessage('success', UI_TEXTS.uploadSuccessful);
    }
  };

  const handleCulturalApprovalUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setFormData(prev => ({ ...prev, culturalApprovalFile: file, culturalApprovalFileName: file.name }));
      onShowMessage('success', UI_TEXTS.uploadSuccessful);
    }
  };

  const validateRequestType = (fd: RentalRequest): string | null => {
    if (!fd.requestType) return UI_TEXTS.requestTypeRequired;
    if (fd.requestType === RequestType.ApprovedPlan) {
      if (!fd.planCode || !fd.planCode.trim()) return UI_TEXTS.planCodeLabel + ' الزامی است.';
    }
    if (fd.requestType === RequestType.ClassProject) {
      if (!fd.professorName || !fd.professorName.trim() || !fd.courseName || !fd.courseName.trim())
        return UI_TEXTS.professorNameLabel + ' و ' + UI_TEXTS.courseNameLabel + ' الزامی است.';
    }
    if (fd.requestType === RequestType.Event) {
      if (!fd.eventOrgName || !fd.eventOrgName.trim()) return UI_TEXTS.eventOrgLabel + ' الزامی است.';
    }
    if (!fd.supportingDocFile && !fd.supportingDocFileName) return UI_TEXTS.supportingDocRequired;
    if (fd.requestType === RequestType.Event && !fd.culturalApprovalFile && !fd.culturalApprovalFileName)
      return UI_TEXTS.culturalApprovalRequired;
    return null;
  };

  const handleSubmit = () => {

    if (!formData.studentName || !formData.studentId || !formData.department || !formData.contactNumber || !formData.email || formData.requestedEquipment.length === 0 || !formData.proposedStartDate || !formData.proposedEndDate) {
      onShowMessage('error', UI_TEXTS.fillRequiredFields);
      return;
    }
    const typeError = validateRequestType(formData);
    if (typeError) {
      onShowMessage('error', typeError);
      return;
    }
    // Further validation (email format, phone format, date validity) can be added here
    onSubmit(formData);
    setFormData(makeInitialFormData(currentUser));
    setSelectedDateRange({from: null, to: null});
  };
  
  const handleGenerateCommitment = () => {
    if (!formData.studentId || !formData.studentName || !formData.department || !formData.contactNumber || !formData.email || formData.requestedEquipment.length === 0 || !formData.proposedStartDate || !formData.proposedEndDate) {
      onShowMessage('error', UI_TEXTS.fillRequiredFields + " (اطلاعات دانشجو، تاریخ و تجهیزات انتخابی برای تولید تعهدنامه ضروری است)");
      return;
    }
    const typeError = validateRequestType(formData);
    if (typeError) {
      onShowMessage('error', typeError);
      return;
    }

    const detailedEquip = formData.requestedEquipment
      .map(reqEq => allEquipment.find(eq => eq.id === reqEq.id))
      .filter(eq => eq !== undefined) as Equipment[];

    if (detailedEquip.length !== formData.requestedEquipment.length) {
      onShowMessage('error', "برخی از تجهیزات انتخاب شده برای تولید PDF یافت نشدند. لطفا صفحه را رفرش کنید.");
      return;
    }
    try {
      generateCommitmentLetterPDF(formData, detailedEquip);
    } catch (err) {
      onShowMessage('error', 'خطا در تولید PDF: ' + (err instanceof Error ? err.message : ''));
    }
  };

  const filteredEquipmentForSelection = availableEquipmentForSelection.filter(eq =>
    eq.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    eq.brand.toLowerCase().includes(searchQuery.toLowerCase()) ||
    eq.model.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="bg-white p-6 md:p-8 rounded-lg shadow-xl space-y-8">
      <h2 className="text-2xl font-bold text-irib-blue text-center mb-6">{UI_TEXTS.requestFormTitle}</h2>

      {/* Student Info Section */}
      <fieldset className="border border-gray-300 p-6 rounded-lg">
        <legend className="text-lg font-semibold text-irib-blue px-2">{UI_TEXTS.studentInfo}</legend>
        <p className="text-xs text-gray-500 mb-3">اطلاعات از پروفایل شما خودکار پر شد — در صورت نیاز ویرایش کنید.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <InputGroup label={UI_TEXTS.fullName} name="studentName" value={formData.studentName} onChange={handleInputChange} required />
          <InputGroup label={UI_TEXTS.studentNumber} name="studentId" value={formData.studentId} onChange={handleInputChange} required />
          <div>
            <label htmlFor="department" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.department} <span className="text-red-500">*</span></label>
            <select id="department" name="department" value={formData.department} onChange={handleInputChange} required className="form-input">
              <option value="">انتخاب کنید...</option>
              {UI_TEXTS.departments.map(dep => <option key={dep} value={dep}>{dep}</option>)}
            </select>
          </div>
          <InputGroup label={UI_TEXTS.contactNumber} name="contactNumber" type="tel" value={formData.contactNumber} onChange={handleInputChange} required />
          <InputGroup label={UI_TEXTS.email} name="email" type="email" value={formData.email} onChange={handleInputChange} required />
        </div>
      </fieldset>

      {/* Request Type — مسیر درخواست */}
      <fieldset className="border border-gray-300 p-6 rounded-lg">
        <legend className="text-lg font-semibold text-irib-blue px-2">{UI_TEXTS.requestTypeTitle} <span className="text-red-500">*</span></legend>
        <p className="text-xs text-gray-500 mb-4">{UI_TEXTS.requestTypeHint}</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { value: RequestType.ApprovedPlan, label: UI_TEXTS.requestTypeApprovedPlan, desc: 'دارای کد طرح مصوب + مصوبه' },
            { value: RequestType.ClassProject, label: UI_TEXTS.requestTypeClassProject, desc: 'نام استاد و درس + تأیید استاد' },
            { value: RequestType.Event, label: UI_TEXTS.requestTypeEvent, desc: 'نامه تشکل + تأییدیه معاونت فرهنگی' },
          ].map(opt => {
            const active = formData.requestType === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, requestType: opt.value }))}
                aria-pressed={active}
                className={`p-4 rounded-lg border-2 text-right transition-all ${active ? 'border-irib-blue bg-blue-50 shadow-md' : 'border-gray-200 bg-gray-50 hover:border-gray-300'}`}
              >
                <span className="flex items-center gap-2">
                  <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${active ? 'border-irib-blue' : 'border-gray-300'}`}>
                    {active && <span className="w-2 h-2 rounded-full bg-irib-blue"></span>}
                  </span>
                  <span className="font-bold text-sm text-irib-blue">{opt.label}</span>
                </span>
                <span className="block text-xs text-gray-500 mt-2">{opt.desc}</span>
              </button>
            );
          })}
        </div>

        {/* Conditional fields per path */}
        {formData.requestType === RequestType.ApprovedPlan && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <InputGroup label={UI_TEXTS.planCodeLabel} name="planCode" value={formData.planCode || ''} onChange={handleInputChange} required />
            <div>
              <label htmlFor="supportingDocFile-upload" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.planDocLabel} <span className="text-red-500">*</span></label>
              <input id="supportingDocFile-upload" type="file" onChange={handleSupportingDocUpload} accept=".pdf,.jpg,.jpeg,.png" className="form-input w-full" />
              {formData.supportingDocFileName && <p className="text-sm text-green-600 mt-2">{UI_TEXTS.selectedFileLabel}: {formData.supportingDocFileName}</p>}
            </div>
          </div>
        )}
        {formData.requestType === RequestType.ClassProject && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <InputGroup label={UI_TEXTS.professorNameLabel} name="professorName" value={formData.professorName || ''} onChange={handleInputChange} required />
            <InputGroup label={UI_TEXTS.courseNameLabel} name="courseName" value={formData.courseName || ''} onChange={handleInputChange} required />
            <div className="md:col-span-2">
              <label htmlFor="supportingDocFile-upload-class" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.professorDocLabel} <span className="text-red-500">*</span></label>
              <input id="supportingDocFile-upload-class" type="file" onChange={handleSupportingDocUpload} accept=".pdf,.jpg,.jpeg,.png" className="form-input w-full" />
              {formData.supportingDocFileName && <p className="text-sm text-green-600 mt-2">{UI_TEXTS.selectedFileLabel}: {formData.supportingDocFileName}</p>}
            </div>
          </div>
        )}
        {formData.requestType === RequestType.Event && (
          <div className="mt-6 space-y-6">
            <div className="bg-amber-50 border border-amber-300 text-amber-800 text-sm rounded-md p-3">{UI_TEXTS.eventGuideNotice}</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <InputGroup label={UI_TEXTS.eventOrgLabel} name="eventOrgName" value={formData.eventOrgName || ''} onChange={handleInputChange} required />
              <div>
                <label htmlFor="supportingDocFile-upload-event" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.eventLetterLabel} <span className="text-red-500">*</span></label>
                <input id="supportingDocFile-upload-event" type="file" onChange={handleSupportingDocUpload} accept=".pdf,.jpg,.jpeg,.png" className="form-input w-full" />
                {formData.supportingDocFileName && <p className="text-sm text-green-600 mt-2">{UI_TEXTS.selectedFileLabel}: {formData.supportingDocFileName}</p>}
              </div>
              <div className="md:col-span-2">
                <label htmlFor="culturalApprovalFile-upload" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.culturalApprovalLabel} <span className="text-red-500">*</span></label>
                <input id="culturalApprovalFile-upload" type="file" onChange={handleCulturalApprovalUpload} accept=".pdf,.jpg,.jpeg,.png" className="form-input w-full" />
                {formData.culturalApprovalFileName && <p className="text-sm text-green-600 mt-2">{UI_TEXTS.selectedFileLabel}: {formData.culturalApprovalFileName}</p>}
              </div>
            </div>
          </div>
        )}
      </fieldset>

      {/* Project Info & Rental Period */}
      <fieldset className="border border-gray-300 p-6 rounded-lg">
        <legend className="text-lg font-semibold text-irib-blue px-2">{UI_TEXTS.projectInfo}</legend>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <InputGroup label={UI_TEXTS.projectTitle} name="projectTitle" value={formData.projectTitle || ''} onChange={handleInputChange} />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.rentalPeriod} <span className="text-red-500">*</span></label>
            <div className="relative">
                  <DatePickerErrorBoundary>
                    <DatePicker
                       value={toDayRange(selectedDateRange)}
                       onChange={handleDateChange}
                       inputPlaceholder={`${UI_TEXTS.proposedStartDate} - ${UI_TEXTS.proposedEndDate}`}
                       shouldHighlightWeekends
                       locale="fa"
                       calendarClassName="responsive-calendar"
                       inputClassName="form-input w-full pr-10"
                       wrapperClassName="w-full"
                       calendarPopperPosition="bottom"
                     />
                   </DatePickerErrorBoundary>
                  <CalendarDaysIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
            </div>
          </div>
        </div>
      </fieldset>

      {/* Equipment Selection */}
      <fieldset className="border border-gray-300 p-6 rounded-lg">
        <legend className="text-lg font-semibold text-irib-blue px-2">{UI_TEXTS.selectEquipment} <span className="text-red-500">*</span></legend>
        <input
            type="text"
            placeholder="جستجوی نام، برند یا مدل تجهیز..."
            className="form-input w-full mb-4"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
        />
        {formData.requestedEquipment.length > 0 && (
            <div className="mb-4 p-3 bg-gray-50 rounded-md border border-gray-200">
                <h4 className="font-semibold text-sm text-gray-700 mb-2">تجهیزات انتخاب شده:</h4>
                <ul className="list-disc list-inside text-sm text-irib-blue">
                    {formData.requestedEquipment.map(eq => <li key={eq.id}>{eq.name}</li>)}
                </ul>
            </div>
        )}
        <div className="max-h-80 overflow-y-auto border border-gray-200 rounded-md p-2 custom-scroll">
          {filteredEquipmentForSelection.length > 0 ? (
            <ul className="space-y-3">
            {filteredEquipmentForSelection.map(eq => {
              const isSelected = formData.requestedEquipment.some(e => e.id === eq.id);
              const isConflicting = isEquipmentConflicting(eq.id, formData.proposedStartDate, formData.proposedEndDate);
              const isDisabled = eq.status === EquipmentStatus.Maintenance || (eq.status === EquipmentStatus.Rented && isConflicting);

              return (
                <li key={eq.id}
                  className={`p-3 rounded-md transition-all duration-150 border
                    ${isSelected ? 'bg-irib-blue text-white shadow-md ring-2 ring-offset-1 ring-irib-blue' : 'bg-gray-50 hover:bg-gray-100 border-gray-200'}
                    ${isDisabled && !isSelected ? 'opacity-60 cursor-not-allowed bg-gray-200' : 'cursor-pointer'}
                  `}
                  onClick={() => !isDisabled && handleEquipmentSelect(eq.id)}
                  aria-disabled={isDisabled}
                  role="checkbox"
                  aria-checked={isSelected}
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="font-semibold">{eq.name}</span> <span className="text-xs">({eq.brand} - {eq.model})</span>
                    </div>
                    <div className="flex items-center">
                        {isConflicting && !isSelected && <InformationCircleIcon title={UI_TEXTS.equipmentConflictWarning} className="w-5 h-5 text-orange-500 mr-2" />}
                        <span className={`text-xs px-2 py-0.5 rounded-full border 
                            ${eq.status === EquipmentStatus.Available ? 'bg-green-100 text-green-700 border-green-300' 
                            : eq.status === EquipmentStatus.Rented ? 'bg-red-100 text-red-700 border-red-300' 
                            : 'bg-yellow-100 text-yellow-700 border-yellow-300'}`}>
                            {eq.status}
                        </span>
                    </div>
                  </div>
                   {isDisabled && !isSelected && (
                        <p className="text-xs text-red-600 mt-1">
                            {eq.status === EquipmentStatus.Maintenance ? "در دست تعمیر" : "احتمال تداخل زمانی یا در اجاره"}
                        </p>
                    )}
                </li>
              );
            })}
          </ul>
          ) : (
             <p className="text-center text-gray-500 py-4">{UI_TEXTS.noEquipmentFound}</p>
          )}
        </div>
      </fieldset>

      {/* Notes & Commitment */}
      <fieldset className="border border-gray-300 p-6 rounded-lg">
        <legend className="text-lg font-semibold text-irib-blue px-2">{UI_TEXTS.additionalNotes} / {UI_TEXTS.commitmentLetter}</legend>
        <div className="space-y-6">
          <div>
            <label htmlFor="notesByStudent" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.additionalNotes}</label>
            <textarea id="notesByStudent" name="notesByStudent" value={formData.notesByStudent} onChange={handleInputChange} rows={3} className="form-input"></textarea>
          </div>
          <div className="space-y-3">
             <button
              type="button"
              onClick={handleGenerateCommitment}
              className={`w-full md:w-auto btn-primary px-4 py-2 rounded-md shadow-sm hover:shadow-md transition-all duration-150 flex items-center justify-center text-sm
                ${(!formData.studentId || !formData.studentName || !formData.department || !formData.contactNumber || !formData.email || formData.requestedEquipment.length === 0 || !formData.proposedStartDate || !formData.proposedEndDate) ? 'opacity-50 cursor-not-allowed' : ''}`}
              disabled={!formData.studentId || !formData.studentName || !formData.department || !formData.contactNumber || !formData.email || formData.requestedEquipment.length === 0 || !formData.proposedStartDate || !formData.proposedEndDate}
              aria-disabled={!formData.studentId || !formData.studentName || !formData.department || !formData.contactNumber || !formData.email || formData.requestedEquipment.length === 0 || !formData.proposedStartDate || !formData.proposedEndDate}
            >
              <DocumentArrowDownIcon className="w-5 h-5 ml-2" />
              {UI_TEXTS.generateAndDownloadCommitment}
            </button>
            <div>
                <label htmlFor="commitmentLetterFile" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.uploadSignedCommitment}</label>
                 <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-gray-300 border-dashed rounded-md">
                    <div className="space-y-1 text-center">
                        <ArrowUpTrayIcon className="mx-auto h-12 w-12 text-gray-400" />
                        <div className="flex text-sm text-gray-600">
                        <label
                            htmlFor="commitmentLetterFile-upload"
                            className="relative cursor-pointer bg-white rounded-md font-medium text-irib-blue hover:text-irib-blue focus-within:outline-none focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-irib-blue"
                        >
                            <span>آپلود فایل</span>
                            <input id="commitmentLetterFile-upload" name="commitmentLetterFile" type="file" className="sr-only" onChange={handleCommitmentFileUpload} accept=".pdf,.jpg,.jpeg,.png" />
                        </label>
                        <p className="pl-1">یا فایل را بکشید و اینجا رها کنید</p>
                        </div>
                        <p className="text-xs text-gray-500">PDF, PNG, JPG تا حجم 5MB</p>
                        {formData.commitmentLetterFileName && <p className="text-sm text-green-600 mt-2">فایل انتخاب شده: {formData.commitmentLetterFileName}</p>}
                    </div>
                 </div>
            </div>
          </div>
        </div>
      </fieldset>

      <button type="button" onClick={handleSubmit} className="w-full btn-primary font-semibold py-3 px-4 rounded-lg shadow-lg hover:shadow-xl transition-shadow duration-300 text-lg">
        {UI_TEXTS.submitRequest}
      </button>
    </div>
  );
};

interface InputGroupProps {
  label: string;
  name: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
}

const InputGroup: React.FC<InputGroupProps> = ({ label, name, value, onChange, type = 'text', required = false, placeholder }) => (
  <div>
    <label htmlFor={name} className="block text-sm font-medium text-gray-700 mb-1">
      {label} {required && <span className="text-red-500">*</span>}
    </label>
    <input
      type={type}
      id={name}
      name={name}
      value={value}
      onChange={onChange}
      required={required}
      placeholder={placeholder || label}
      className="form-input"
    />
  </div>
);

const StudentDashboard: React.FC<{ requests: RentalRequest[], equipmentList: Equipment[], currentUser?: RegisteredUser | null }> = ({ requests, equipmentList, currentUser }) => {
  const kycBanner = (() => {
    const s = (currentUser as any)?.kycStatus as string | undefined;
    if (!s) return { text: 'احراز هویت تکمیل نشده — برای ثبت درخواست، KYC را تکمیل کنید.', cls: 'bg-yellow-50 border-yellow-300 text-yellow-800' };
    if (s === 'در انتظار بررسی') return { text: UI_TEXTS.kycAwaitingNotice, cls: 'bg-blue-50 border-blue-300 text-blue-800' };
    if (s === 'تأیید شده') return { text: UI_TEXTS.kycApprovedNotice, cls: 'bg-green-50 border-green-300 text-green-800' };
    if (s === 'رد شده') return { text: `${UI_TEXTS.kycRejectedNotice} ${((currentUser as any)?.kycRejectionReason as string) || ''}`, cls: 'bg-red-50 border-red-300 text-red-800' };
    return null;
  })();
  const [selectedRequestForModal, setSelectedRequestForModal] = useState<RentalRequest | null>(null);

  const handleDownloadPDF = (req: RentalRequest) => {
    try {
      const detailedEquip = req.requestedEquipment
        .map(sel => equipmentList.find(eq => eq.id === sel.id))
        .filter(eq => eq !== undefined) as Equipment[];
      if (detailedEquip.length === 0) {
        alert('تجهیزاتی برای تولید PDF یافت نشد.');
        return;
      }
      generateCommitmentLetterPDF(req, detailedEquip);
    } catch (err) {
      console.error('PDF error:', err);
      alert('خطا در تولید PDF');
    }
  };

  const getEquipmentNames = (ids: SelectedEquipmentInfo[]): string => {
    return ids.map(selEq => selEq.name).join('، ');
  };

  if (requests.length === 0) {
    return (
      <div className="bg-white p-6 rounded-lg shadow-xl text-center">
        <InformationCircleIcon className="w-12 h-12 text-irib-blue mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-irib-blue mb-4">{UI_TEXTS.studentDashboardTitle}</h2>
        {kycBanner && <div className={`mb-4 p-3 rounded border text-sm ${kycBanner.cls}`}>{kycBanner.text}</div>}
        <p className="text-gray-600">{UI_TEXTS.noRequestsFound}</p>
      </div>
    );
  }

  return (
    <div className="bg-white p-6 rounded-lg shadow-xl">
      {kycBanner && <div className={`mb-4 p-3 rounded border text-sm ${kycBanner.cls}`}>{kycBanner.text}</div>}
      <h2 className="text-2xl font-bold text-irib-blue mb-6">{UI_TEXTS.studentDashboardTitle}</h2>
      <div className="overflow-x-auto custom-scroll">
        <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">شناسه</th>
              <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">{UI_TEXTS.requestDate}</th>
              <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">{UI_TEXTS.equipmentRequested}</th>
              <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">{UI_TEXTS.rentalPeriod}</th>
              <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">{UI_TEXTS.status}</th>
              <th scope="col" className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">{UI_TEXTS.actions}</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {requests.sort((a,b) => new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime()).map(req => (
              <tr key={req.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700 font-mono">{req.id.substring(0,8)}...</td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">{formatDateForDisplay(req.requestDate)}</td>
                <td className="px-4 py-3 text-sm text-gray-700 max-w-xs truncate" title={getEquipmentNames(req.requestedEquipment)}>{getEquipmentNames(req.requestedEquipment)}</td>
                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                  {formatDateForDisplay(req.proposedStartDate)} - {formatDateForDisplay(req.proposedEndDate)}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-sm">
                    <StatusBadge status={req.status} />
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-sm font-medium">
                  <div className="flex gap-2">
                    <button onClick={() => setSelectedRequestForModal(req)} className="text-irib-blue hover:text-blue-700 flex items-center">
                      <EyeIcon className="w-5 h-5 mr-1"/> {UI_TEXTS.details}
                    </button>
                    <button onClick={() => handleDownloadPDF(req)} className="text-green-600 hover:text-green-800 flex items-center" title="تولید و دانلود تعهدنامه">
                      <DocumentArrowDownIcon className="w-5 h-5 mr-1"/> دانلود
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
       {selectedRequestForModal && (
        <RequestDetailsModal
          isOpen={!!selectedRequestForModal}
          onClose={() => setSelectedRequestForModal(null)}
          request={selectedRequestForModal}
          equipmentList={equipmentList}
          userRole={UserRole.Student}
        />
      )}
    </div>
  );
};

const AdminDashboard: React.FC<{
  requests: RentalRequest[];
  equipmentList: Equipment[];
  onUpdateRequestStatus: (requestId: string, newStatus: RequestStatus, adminNotes?: string, actualStartDate?: string, actualEndDate?: string) => void;
  onShowMessage: (type: 'success' | 'error' | 'info', text: string) => void;
}> = ({ requests, equipmentList, onUpdateRequestStatus, onShowMessage }) => {
  const [filterStatus, setFilterStatus] = useState<RequestStatus | string>(UI_TEXTS.allStatuses);
  const [filterType, setFilterType] = useState<string>(UI_TEXTS.allRequestTypes);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRequestForModal, setSelectedRequestForModal] = useState<RentalRequest | null>(null);
  const [requestToUpdate, setRequestToUpdate] = useState<{id: string, newStatus: RequestStatus, notes: string, actualStart?: string, actualEnd?: string, items?: ChecklistItem[]} | null>(null);
  const [unitsMap, setUnitsMap] = useState<Record<string, EquipmentUnit[]>>({});

  useEffect(() => {
    if (!requestToUpdate?.items || requestToUpdate.newStatus !== RequestStatus.Delivered) return;
    const ids = Array.from(new Set(requestToUpdate.items.map(i => i.id)));
    Promise.all(ids.map(async id => [id, await db.getUnits(id)] as const))
      .then(entries => {
        const map: Record<string, EquipmentUnit[]> = {};
        for (const [id, units] of entries) {
          if (units) map[id] = units;
        }
        setUnitsMap(map);
      });
  }, [requestToUpdate?.id, requestToUpdate?.newStatus]);

  const lateDays = useMemo(() => {
    if (!requestToUpdate || requestToUpdate.newStatus !== RequestStatus.Returned) return 0;
    const req = requests.find(r => r.id === requestToUpdate.id);
    if (!req || !req.proposedEndDate || !requestToUpdate.actualEnd) return 0;
    const diff = new Date(requestToUpdate.actualEnd).getTime() - new Date(req.proposedEndDate).getTime();
    return diff > 0 ? Math.ceil(diff / 86400000) : 0;
  }, [requestToUpdate, requests]);

  const statusOptions = [UI_TEXTS.allStatuses, ...Object.values(RequestStatus)];

  const filteredRequests = useMemo(() => {
    return requests.filter(req => {
      const statusMatch = filterStatus === UI_TEXTS.allStatuses || req.status === filterStatus;
      const typeMatch = filterType === UI_TEXTS.allRequestTypes || (req.requestType || UI_TEXTS.unknownRequestType) === filterType;
      const termMatch = searchTerm === '' ||
        req.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        req.studentId.includes(searchTerm) ||
        req.requestedEquipment.some(e => e.name.toLowerCase().includes(searchTerm.toLowerCase()));
      return statusMatch && typeMatch && termMatch;
    }).sort((a,b) => new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime());
  }, [requests, filterStatus, filterType, searchTerm]);

  const handleStatusUpdateAction = (reqId: string, newStatus: RequestStatus) => {
    const req = requests.find(r => r.id === reqId);
    if (!req) return;

    let defaultActualStart = undefined;
    let defaultActualEnd = undefined;

    if (newStatus === RequestStatus.Delivered && !req.actualStartDate) {
        defaultActualStart = new Date().toISOString();
    }
    if (newStatus === RequestStatus.Returned && !req.actualEndDate) {
        defaultActualEnd = new Date().toISOString();
    }

    const isDelivery = newStatus === RequestStatus.Delivered;
    const isReturn = newStatus === RequestStatus.Returned;
    const items: ChecklistItem[] | undefined = (isDelivery || isReturn)
      ? req.requestedEquipment.map(selEq => ({
          id: selEq.id,
          name: selEq.name,
          condition: 'سالم' as ItemCondition,
          accessories: '',
          notes: '',
        }))
      : undefined;

    setRequestToUpdate({
        id: reqId,
        newStatus,
        notes: req.notesByAdmin || '',
        actualStart: defaultActualStart || (req.actualStartDate ? req.actualStartDate : undefined), // Keep existing if present
        actualEnd: defaultActualEnd || (req.actualEndDate ? req.actualEndDate : undefined), // Keep existing if present
        items,
    });
  };

  const updateChecklistItem = (index: number, patch: Partial<ChecklistItem>) => {
    setRequestToUpdate(prev => prev && prev.items ? {
      ...prev,
      items: prev.items.map((it, i) => i === index ? { ...it, ...patch } : it),
    } : prev);
  };
  
  const confirmStatusUpdate = () => {
    if (requestToUpdate) {
        const patch = requestToUpdate.items
          ? (requestToUpdate.newStatus === RequestStatus.Delivered
              ? { deliveryItems: requestToUpdate.items }
              : { returnItems: requestToUpdate.items })
          : undefined;
        onUpdateRequestStatus(requestToUpdate.id, requestToUpdate.newStatus, requestToUpdate.notes, requestToUpdate.actualStart, requestToUpdate.actualEnd, patch);
        setRequestToUpdate(null);
    }
  };
  
  const getEquipmentNames = (ids: SelectedEquipmentInfo[]): string => {
    return ids.map(selEq => selEq.name).join('، ');
  };


  if (requests.length === 0) {
     return (
      <div className="bg-white p-6 rounded-lg shadow-xl text-center">
        <InformationCircleIcon className="w-12 h-12 text-irib-blue mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-irib-blue mb-4">{UI_TEXTS.adminDashboardTitle}</h2>
        <p className="text-gray-600">{UI_TEXTS.noRequestsFound}</p>
      </div>
    );
  }

  return (
    <div className="bg-white p-6 rounded-lg shadow-xl">
      <h2 className="text-2xl font-bold text-irib-blue mb-6">{UI_TEXTS.adminDashboardTitle}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="relative">
            <input
                type="text"
                placeholder="جستجو نام دانشجو، شماره دانشجویی، تجهیز..."
                className="form-input w-full pr-10"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
            />
             <SearchIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
        </div>
        <SelectFilter label={UI_TEXTS.filterByStatus} value={filterStatus} onChange={setFilterStatus} options={statusOptions} />
        <SelectFilter label={UI_TEXTS.requestTypeTitle} value={filterType} onChange={setFilterType} options={[UI_TEXTS.allRequestTypes, ...Object.values(RequestType), UI_TEXTS.unknownRequestType]} />
      </div>

      <div className="overflow-x-auto custom-scroll">
        <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="th-cell">{UI_TEXTS.fullName}</th>
              <th className="th-cell">{UI_TEXTS.studentNumber}</th>
              <th className="th-cell">{UI_TEXTS.requestTypeTitle}</th>
              <th className="th-cell">{UI_TEXTS.equipmentRequested}</th>
              <th className="th-cell">{UI_TEXTS.rentalPeriod}</th>
              <th className="th-cell">{UI_TEXTS.status}</th>
              <th className="th-cell">{UI_TEXTS.actions}</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredRequests.map(req => (
              <tr key={req.id} className="hover:bg-gray-50 transition-colors">
                <td className="td-cell">{req.studentName}</td>
                <td className="td-cell font-mono">{req.studentId}</td>
                <td className="td-cell"><span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-irib-blue border border-blue-200 whitespace-nowrap">{req.requestType || UI_TEXTS.unknownRequestType}</span></td>
                <td className="td-cell max-w-xs truncate" title={getEquipmentNames(req.requestedEquipment)}>{getEquipmentNames(req.requestedEquipment)}</td>
                <td className="td-cell">
                  {formatDateForDisplay(req.proposedStartDate)} - {formatDateForDisplay(req.proposedEndDate)}
                </td>
                <td className="td-cell"><StatusBadge status={req.status} /></td>
                <td className="td-cell space-y-1 md:space-y-0 md:space-x-1 md:space-x-reverse">
                  <button onClick={() => setSelectedRequestForModal(req)} className="btn-icon text-irib-blue hover:text-blue-700" title={UI_TEXTS.details}><EyeIcon /></button>
                  {req.status === RequestStatus.Pending && (
                    <>
                      <button onClick={() => handleStatusUpdateAction(req.id, RequestStatus.Approved)} className="btn-icon text-green-500 hover:text-green-700" title={UI_TEXTS.confirm}><CheckCircleIcon /></button>
                      <button onClick={() => handleStatusUpdateAction(req.id, RequestStatus.Rejected)} className="btn-icon text-red-500 hover:text-red-700" title={UI_TEXTS.reject}><XCircleIcon /></button>
                    </>
                  )}
                  {req.status === RequestStatus.Approved && (
                    <button onClick={() => handleStatusUpdateAction(req.id, RequestStatus.Delivered)} className="btn-icon text-blue-500 hover:text-blue-700" title={UI_TEXTS.markDelivered}><ArrowUpTrayIcon className="w-5 h-5 transform rotate-90" /></button>
                  )}
                  {req.status === RequestStatus.Delivered && (
                     <button onClick={() => handleStatusUpdateAction(req.id, RequestStatus.Returned)} className="btn-icon text-purple-500 hover:text-purple-700" title={UI_TEXTS.markReturned}><DocumentArrowDownIcon className="w-5 h-5 transform -rotate-90" /></button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filteredRequests.length === 0 && <p className="text-center text-gray-500 py-10">{UI_TEXTS.noRequestsFound}</p>}
      </div>
      {selectedRequestForModal && (
        <RequestDetailsModal
          isOpen={!!selectedRequestForModal}
          onClose={() => setSelectedRequestForModal(null)}
          request={selectedRequestForModal}
          equipmentList={equipmentList}
          userRole={UserRole.Admin}
          onUpdatePenalties={async (reqId, pens) => {
            const ok = await db.updatePenalties(reqId, pens);
            if (ok) {
              setRentalRequests(prev => prev.map(r => r.id === reqId ? { ...r, penalties: pens } : r));
              setSelectedRequestForModal(prev => prev && prev.id === reqId ? { ...prev, penalties: pens } : prev);
              onShowMessage('success', UI_TEXTS.statusUpdatedSuccessfully);
            } else {
              onShowMessage('error', UI_TEXTS.errorOccurred);
            }
          }}
          onUpdateRequestStatus={(reqId, newStatus, notes, actualStart, actualEnd, patch) => {
             // This prop is used by RequestDetailsModal to initiate an update,
             // which will then show the confirmation modal in AdminDashboard.
             setRequestToUpdate({id: reqId, newStatus, notes, actualStart, actualEnd, items: patch?.items ?? (patch?.deliveryItems ?? patch?.returnItems)});
          }}
        />
      )}
       {requestToUpdate && (
        <Modal isOpen={!!requestToUpdate} onClose={() => setRequestToUpdate(null)} title="تایید بروزرسانی وضعیت" size="3xl">
            <p className="mb-4">آیا از تغییر وضعیت این درخواست به "{requestToUpdate.newStatus}" مطمئن هستید؟</p>
            {lateDays > 0 && (
              <div className="mb-4 p-3 bg-orange-50 border border-orange-200 rounded-md text-sm text-orange-800">
                {UI_TEXTS.lateFeeNotice(lateDays)} — می‌توانید از بخش جزئیات درخواست، جریمه دیرکرد ثبت کنید.
              </div>
            )}
            {(requestToUpdate.newStatus === RequestStatus.Delivered || requestToUpdate.newStatus === RequestStatus.Returned) &&
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {requestToUpdate.newStatus === RequestStatus.Delivered ? UI_TEXTS.actualStartDate : UI_TEXTS.actualEndDate}
                </label>
                <input type="date"
                    className="form-input"
                    value={requestToUpdate.actualStart && requestToUpdate.newStatus === RequestStatus.Delivered ? requestToUpdate.actualStart.substring(0,10) :
                           requestToUpdate.actualEnd && requestToUpdate.newStatus === RequestStatus.Returned ? requestToUpdate.actualEnd.substring(0,10) :
                           new Date().toISOString().substring(0,10) }
                    onChange={(e) => {
                        const newDate = new Date(e.target.value).toISOString();
                        setRequestToUpdate(prev => prev ? {
                            ...prev,
                            [requestToUpdate.newStatus === RequestStatus.Delivered ? 'actualStart' : 'actualEnd']: newDate
                        } : null);
                    }}
                />
              </div>
            }
            {requestToUpdate.items && requestToUpdate.items.length > 0 && (
              <div className="mb-4">
                <h4 className="text-sm font-bold text-irib-blue mb-2">
                  {requestToUpdate.newStatus === RequestStatus.Delivered ? UI_TEXTS.deliveryChecklist : UI_TEXTS.returnChecklist}
                </h4>
                <div className="space-y-3 max-h-64 overflow-y-auto custom-scroll pl-1">
                  {requestToUpdate.items.map((item, idx) => (
                    <div key={item.id} className="border border-gray-200 rounded-md p-3 bg-gray-50 space-y-2">
                      <p className="text-sm font-semibold text-gray-800">{item.name}</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-medium text-gray-500 mb-1">{UI_TEXTS.conditionLabel}</label>
                          <select
                            value={item.condition}
                            onChange={(e) => updateChecklistItem(idx, { condition: e.target.value as ItemCondition })}
                            className={`form-input text-sm py-1.5 ${item.condition !== 'سالم' ? 'border-red-400 bg-red-50' : ''}`}
                          >
                            <option value="سالم">سالم</option>
                            <option value="خسارت‌دار">خسارت‌دار</option>
                            <option value="نقص فنی">نقص فنی</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-500 mb-1">{UI_TEXTS.accessoriesLabel}</label>
                          <input
                            type="text"
                            value={item.accessories}
                            onChange={(e) => updateChecklistItem(idx, { accessories: e.target.value })}
                            placeholder="مثال: کیف، شارژر، باتری"
                            className="form-input text-sm py-1.5"
                          />
                        </div>
                      </div>
                      {requestToUpdate.newStatus === RequestStatus.Delivered && unitsMap[item.id] && (
                        <div>
                          <label className="block text-xs font-medium text-gray-500 mb-1">{UI_TEXTS.serialNumberLabel}</label>
                          <select
                            value={item.unitId || ''}
                            onChange={(e) => {
                              const unit = unitsMap[item.id].find(u => u.id === e.target.value);
                              updateChecklistItem(idx, { unitId: e.target.value || undefined, unitSerial: unit?.serialNumber });
                            }}
                            className="form-input text-sm py-1.5 font-mono"
                          >
                            <option value="">انتخاب سریال...</option>
                            {unitsMap[item.id].map(u => (
                              <option key={u.id} value={u.id} disabled={u.status === 'خارج از سرویس'}>
                                {u.serialNumber} ({u.status})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {requestToUpdate.newStatus === RequestStatus.Returned && item.unitSerial && (
                        <p className="text-xs text-gray-500">سریال تحویل‌شده: <span className="font-mono font-semibold">{item.unitSerial}</span></p>
                      )}
                      <input
                        type="text"
                        value={item.notes || ''}
                        onChange={(e) => updateChecklistItem(idx, { notes: e.target.value })}
                        placeholder="توضیحات (اختیاری)"
                        className="form-input text-sm py-1.5"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mb-4">
                <label htmlFor="adminNotesModal" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.adminNotes} (اختیاری)</label>
                <textarea
                    id="adminNotesModal"
                    rows={3}
                    className="form-input"
                    value={requestToUpdate.notes}
                    onChange={(e) => setRequestToUpdate(prev => prev ? {...prev, notes: e.target.value} : null)}
                    placeholder="توضیحات لازم را وارد کنید..."
                />
            </div>
            <div className="flex justify-end space-x-3 space-x-reverse">
                <button onClick={() => setRequestToUpdate(null)} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md border border-gray-300">
                    {UI_TEXTS.cancel}
                </button>
                <button onClick={confirmStatusUpdate} className="btn-primary px-4 py-2 text-sm font-medium rounded-md">
                    {UI_TEXTS.confirm}
                </button>
            </div>
        </Modal>
      )}
    </div>
  );
};

const AdminEquipmentManagement: React.FC<{
  equipment: Equipment[];
  onAddEquipment: (newEq: Omit<Equipment, 'id' | 'history'>) => void;
  onUpdateEquipment: (updatedEq: Equipment) => void;
  onDeleteEquipment: (eqId: string) => void;
}> = ({ equipment, onAddEquipment, onUpdateEquipment, onDeleteEquipment }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEquipment, setEditingEquipment] = useState<Equipment | null>(null);
  const [unitsFor, setUnitsFor] = useState<Equipment | null>(null);
  const [unitList, setUnitList] = useState<EquipmentUnit[] | null>(null);
  const [newSerial, setNewSerial] = useState('');
  const [newUnitNotes, setNewUnitNotes] = useState('');
  const initialFormState: Omit<Equipment, 'id' | 'history'> = {
    assetNumber: '', name: '', type: EquipmentType.Other, brand: '', model: '',
    description: '', imageUrl: '', status: EquipmentStatus.Available
  };
  const [formState, setFormState] = useState(initialFormState);

  const handleOpenModal = (eq?: Equipment) => {
    if (eq) {
      setEditingEquipment(eq);
      setFormState(eq);
    } else {
      setEditingEquipment(null);
      setFormState(initialFormState);
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingEquipment(null);
    setFormState(initialFormState);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormState(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = () => {
    
    if (!formState.name || !formState.assetNumber || !formState.type || !formState.brand || !formState.model) {
        alert(UI_TEXTS.fillRequiredFields + " (نام، شماره اموال، نوع، برند و مدل)");
        return;
    }
    if (editingEquipment) {
      onUpdateEquipment({ ...editingEquipment, ...formState });
    } else {
      onAddEquipment(formState);
    }
    handleCloseModal();
  };

  const handleDelete = (eqId: string) => {
    if (window.confirm(`آیا از حذف این تجهیز (${equipment.find(e=>e.id===eqId)?.name}) مطمئن هستید؟`)) {
      onDeleteEquipment(eqId);
    }
  };

  const loadUnits = async (eq: Equipment) => {
    setUnitsFor(eq);
    setUnitList(null);
    setNewSerial('');
    setNewUnitNotes('');
    const units = await db.getUnits(eq.id);
    setUnitList(units || []);
  };

  const handleAddUnit = async () => {
    if (!unitsFor || !newSerial.trim()) return;
    const result = await db.addUnit(unitsFor.id, newSerial.trim(), newUnitNotes.trim());
    if (result.ok) {
      await loadUnits(unitsFor);
    } else {
      alert(result.error || UI_TEXTS.errorOccurred);
    }
  };

  const handleChangeUnitStatus = async (unitId: string, status: UnitStatus) => {
    const result = await db.updateUnit(unitId, { status });
    if (!result.ok) alert(result.error || UI_TEXTS.errorOccurred);
    if (unitsFor) await loadUnits(unitsFor);
  };

  const handleRenameUnit = async (unit: EquipmentUnit) => {
    const serial = window.prompt('شماره سریال جدید:', unit.serialNumber);
    if (!serial || serial === unit.serialNumber) return;
    const result = await db.updateUnit(unit.id, { serialNumber: serial.trim() });
    if (result.ok) {
      if (unitsFor) await loadUnits(unitsFor);
    } else {
      alert(result.error || UI_TEXTS.errorOccurred);
    }
  };

  const handleDeleteUnit = async (unitId: string) => {
    if (!window.confirm('حذف این واحد؟')) return;
    const ok = await db.deleteUnit(unitId);
    if (ok && unitsFor) await loadUnits(unitsFor);
  };


  return (
    <div className="bg-white p-6 rounded-lg shadow-xl">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-irib-blue">{UI_TEXTS.adminEquipmentManagement}</h2>
        <button onClick={() => handleOpenModal()} className="btn-primary px-4 py-2 rounded-md flex items-center">
          <PlusCircleIcon className="w-5 h-5 ml-2" /> {UI_TEXTS.addNewEquipment}
        </button>
      </div>

      <div className="overflow-x-auto custom-scroll">
        <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="th-cell">{UI_TEXTS.assetNumber}</th>
              <th className="th-cell">{UI_TEXTS.equipmentName}</th>
              <th className="th-cell">{UI_TEXTS.equipmentType}</th>
              <th className="th-cell">{UI_TEXTS.brand}</th>
              <th className="th-cell">{UI_TEXTS.model}</th>
              <th className="th-cell">{UI_TEXTS.status}</th>
              <th className="th-cell">{UI_TEXTS.actions}</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {equipment.map(eq => (
              <tr key={eq.id} className="hover:bg-gray-50 transition-colors">
                <td className="td-cell font-mono">{eq.assetNumber}</td>
                <td className="td-cell">{eq.name}</td>
                <td className="td-cell">{eq.type}</td>
                <td className="td-cell">{eq.brand}</td>
                <td className="td-cell">{eq.model}</td>
                <td className="td-cell"><StatusBadge status={eq.status} /></td>
                <td className="td-cell space-x-1 space-x-reverse">
                  <button onClick={() => handleOpenModal(eq)} className="btn-icon text-blue-500 hover:text-blue-700" title={UI_TEXTS.editEquipment}><EditIcon /></button>
                  <button onClick={() => loadUnits(eq)} className="btn-icon text-irib-blue hover:text-blue-700" title={UI_TEXTS.unitsTitle}><ListIcon /></button>
                  <button onClick={() => handleDelete(eq.id)} className="btn-icon text-red-500 hover:text-red-700" title={UI_TEXTS.deleteEquipment}><DeleteIcon /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
         {equipment.length === 0 && <p className="text-center text-gray-500 py-10">{UI_TEXTS.noEquipmentFound}</p>}
      </div>

      <Modal isOpen={isModalOpen} onClose={handleCloseModal} title={editingEquipment ? UI_TEXTS.editEquipment : UI_TEXTS.addNewEquipment} size="2xl">
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputGroup label={UI_TEXTS.assetNumber} name="assetNumber" value={formState.assetNumber} onChange={handleChange} required />
            <InputGroup label={UI_TEXTS.equipmentName} name="name" value={formState.name} onChange={handleChange} required />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="type" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.equipmentType} <span className="text-red-500">*</span></label>
              <select id="type" name="type" value={formState.type} onChange={handleChange} className="form-input">
                {Object.values(EquipmentType).map(type => <option key={type} value={type}>{type}</option>)}
              </select>
            </div>
            <InputGroup label={UI_TEXTS.brand} name="brand" value={formState.brand} onChange={handleChange} required />
            <InputGroup label={UI_TEXTS.model} name="model" value={formState.model} onChange={handleChange} required />
          </div>
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.description}</label>
            <textarea id="description" name="description" value={formState.description} onChange={handleChange} rows={3} className="form-input"></textarea>
          </div>
          <InputGroup label={UI_TEXTS.imageUrl} name="imageUrl" value={formState.imageUrl} onChange={handleChange} placeholder="https://example.com/image.jpg"/>
          <div>
            <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.status} <span className="text-red-500">*</span></label>
            <select id="status" name="status" value={formState.status} onChange={handleChange} className="form-input">
              {Object.values(EquipmentStatus).map(status => <option key={status} value={status}>{status}</option>)}
            </select>
          </div>
          <div className="flex justify-end space-x-3 space-x-reverse pt-4">
            <button type="button" onClick={handleCloseModal} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md border border-gray-300">
              {UI_TEXTS.cancel}
            </button>
            <button type="button" onClick={handleSubmit} className="btn-primary px-4 py-2 text-sm font-medium rounded-md">
              {UI_TEXTS.saveChanges}
            </button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!unitsFor} onClose={() => setUnitsFor(null)} title={`${UI_TEXTS.unitsTitle} — ${unitsFor?.name || ''}`} size="2xl">
        {unitList === null ? (
          <p className="text-center text-gray-500 py-6">...</p>
        ) : (
          <div className="space-y-4">
            <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="th-cell">{UI_TEXTS.serialNumberLabel}</th>
                  <th className="th-cell">{UI_TEXTS.unitStatusLabel}</th>
                  <th className="th-cell">توضیحات</th>
                  <th className="th-cell">{UI_TEXTS.actions}</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {unitList.map(u => (
                  <tr key={u.id}>
                    <td className="td-cell font-mono">{u.serialNumber}</td>
                    <td className="td-cell">
                      <select
                        value={u.status}
                        onChange={(e) => handleChangeUnitStatus(u.id, e.target.value as UnitStatus)}
                        className={`form-input text-sm py-1 ${u.status !== 'آزاد' ? 'border-orange-400 bg-orange-50' : ''}`}
                      >
                        <option value="آزاد">آزاد</option>
                        <option value="در اجاره">در اجاره</option>
                        <option value="در دست تعمیر">در دست تعمیر</option>
                        <option value="خارج از سرویس">خارج از سرویس</option>
                      </select>
                    </td>
                    <td className="td-cell whitespace-normal">{u.notes || '-'}</td>
                    <td className="td-cell space-x-1 space-x-reverse">
                      <button onClick={() => handleRenameUnit(u)} className="btn-icon text-blue-500 hover:text-blue-700" title={UI_TEXTS.editEquipment}><EditIcon /></button>
                      <button onClick={() => handleDeleteUnit(u.id)} className="btn-icon text-red-500 hover:text-red-700" title={UI_TEXTS.deleteEquipment}><DeleteIcon /></button>
                    </td>
                  </tr>
                ))}
                {unitList.length === 0 && (
                  <tr><td colSpan={4} className="text-center text-gray-500 py-6">واحدی ثبت نشده است.</td></tr>
                )}
              </tbody>
            </table>
            <div className="border-t border-gray-200 pt-4 grid grid-cols-1 md:grid-cols-3 gap-2 items-end">
              <InputGroup label={UI_TEXTS.serialNumberLabel} name="newSerial" value={newSerial} onChange={(e) => setNewSerial(e.target.value)} required placeholder="مثال: IRIB-001-U02" />
              <InputGroup label="توضیحات" name="newUnitNotes" value={newUnitNotes} onChange={(e) => setNewUnitNotes(e.target.value)} />
              <button onClick={handleAddUnit} disabled={!newSerial.trim()} className="btn-primary px-4 py-2 rounded-md disabled:opacity-50">
                <PlusCircleIcon className="w-5 h-5 ml-1 inline" /> {UI_TEXTS.addUnitAction}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

const ROLE_CODE: Record<string, string> = {
  [UserRole.Admin]: 'admin',
  [UserRole.Student]: 'student',
  [UserRole.Warehouse]: 'warehouse',
  [UserRole.Tech]: 'tech',
};

const AdminUserManagement: React.FC<{
  users: RegisteredUser[];
  currentUsername: string;
  onShowMessage: (type: 'success' | 'error' | 'info', text: string) => void;
  onDataChanged: () => Promise<void>;
}> = ({ users, currentUsername, onShowMessage, onDataChanged }) => {
  const handleToggleActive = async (user: RegisteredUser) => {
    const ok = await db.updateUser(user.studentId, { active: !user.active });
    if (ok) {
      onShowMessage('success', UI_TEXTS.userUpdatedSuccessfully);
    } else {
      onShowMessage('error', UI_TEXTS.errorOccurred);
    }
    await onDataChanged();
  };

  const handleChangeRole = async (user: RegisteredUser, role: string) => {
    const ok = await db.updateUser(user.studentId, { role });
    if (ok) {
      onShowMessage('success', UI_TEXTS.userUpdatedSuccessfully);
    } else {
      onShowMessage('error', UI_TEXTS.errorOccurred);
    }
    await onDataChanged();
  };

  const handleResetPassword = async (user: RegisteredUser) => {
    const newPass = window.prompt(`رمز عبور جدید برای «${user.fullName}» (${user.studentId}):`);
    if (!newPass) return;
    if (newPass.length < 4) {
      onShowMessage('error', 'رمز عبور باید حداقل ۴ کاراکتر باشد.');
      return;
    }
    const ok = await db.resetUserPassword(user.studentId, newPass);
    if (ok) {
      onShowMessage('success', UI_TEXTS.passwordResetSuccessfully);
    } else {
      onShowMessage('error', UI_TEXTS.errorOccurred);
    }
  };

  const handleDelete = async (user: RegisteredUser) => {
    if (!window.confirm(`آیا از حذف کاربر «${user.fullName}» مطمئن هستید؟`)) return;
    const ok = await db.deleteUser(user.studentId);
    if (ok) {
      onShowMessage('success', UI_TEXTS.userDeletedSuccessfully);
    } else {
      onShowMessage('error', 'حذف کاربر ناموفق بود.');
    }
    await onDataChanged();
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-xl">
      <h2 className="text-2xl font-bold text-irib-blue mb-6">{UI_TEXTS.userManagementTitle}</h2>
      <div className="overflow-x-auto custom-scroll">
        <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="th-cell">{UI_TEXTS.fullName}</th>
              <th className="th-cell">{UI_TEXTS.studentNumber}</th>
              <th className="th-cell">{UI_TEXTS.department}</th>
              <th className="th-cell">{UI_TEXTS.roleLabel}</th>
              <th className="th-cell">{UI_TEXTS.accountStatus}</th>
              <th className="th-cell">{UI_TEXTS.actions}</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {users.map(u => (
              <tr key={u.id} className={`hover:bg-gray-50 transition-colors ${u.active === false ? 'opacity-60' : ''}`}>
                <td className="td-cell">{u.fullName}</td>
                <td className="td-cell font-mono">
                  {u.studentId}
                  {u.studentId === currentUsername && <span className="text-xs text-irib-blue mr-1">(شما)</span>}
                </td>
                <td className="td-cell">{u.department || '-'}</td>
                <td className="td-cell">
                  <select
                    value={ROLE_CODE[u.role] || 'student'}
                    disabled={u.studentId === currentUsername}
                    onChange={(e) => handleChangeRole(u, e.target.value)}
                    className="form-input text-sm py-1"
                  >
                    <option value="student">دانشجو</option>
                    <option value="warehouse">انباردار</option>
                    <option value="tech">مسئول فنی</option>
                    <option value="admin">ادمین</option>
                  </select>
                </td>
                <td className="td-cell">
                  <button
                    onClick={() => u.studentId !== currentUsername && handleToggleActive(u)}
                    disabled={u.studentId === currentUsername}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${u.active === false ? 'bg-red-100 text-red-700 border-red-300' : 'bg-green-100 text-green-700 border-green-300'} ${u.studentId !== currentUsername ? 'cursor-pointer' : 'cursor-not-allowed'}`}
                  >
                    {u.active === false ? UI_TEXTS.inactiveAccount : UI_TEXTS.activeAccount}
                  </button>
                </td>
                <td className="td-cell space-x-1 space-x-reverse">
                  <button onClick={() => handleResetPassword(u)} className="btn-icon text-blue-500 hover:text-blue-700" title={UI_TEXTS.resetUserPasswordAction}><EditIcon /></button>
                  {u.studentId !== currentUsername && (
                    <button onClick={() => handleDelete(u)} className="btn-icon text-red-500 hover:text-red-700" title={UI_TEXTS.deleteUserAction}><DeleteIcon /></button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {users.length === 0 && <p className="text-center text-gray-500 py-10">{UI_TEXTS.noUsersFound}</p>}
      </div>
    </div>
  );
};

const ProfilePage: React.FC<{
  user: RegisteredUser;
  onShowMessage: (type: 'success' | 'error' | 'info', text: string) => void;
}> = ({ user, onShowMessage }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      onShowMessage('error', 'لطفاً تمامی فیلدها را پر کنید.');
      return;
    }
    if (newPassword.length < 4) {
      onShowMessage('error', 'رمز عبور باید حداقل ۴ کاراکتر باشد.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onShowMessage('error', 'رمز عبور و تکرار آن مطابقت ندارند.');
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await db.changePassword(currentPassword, newPassword);
      if (result.ok) {
        onShowMessage('success', UI_TEXTS.passwordChangedSuccessfully);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        onShowMessage('error', result.error || UI_TEXTS.passwordChangeFailed);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div className="bg-white p-6 rounded-lg shadow-xl">
        <h2 className="text-2xl font-bold text-irib-blue mb-4">اطلاعات حساب</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <InfoItem label={UI_TEXTS.fullName} value={user.fullName} />
          <InfoItem label={UI_TEXTS.studentNumber} value={user.studentId} />
          <InfoItem label={UI_TEXTS.department} value={user.department || '-'} />
          <InfoItem label={UI_TEXTS.email} value={user.email || '-'} />
        </div>
      </div>
      <div className="bg-white p-6 rounded-lg shadow-xl">
        <h3 className="text-xl font-bold text-irib-blue mb-4">{UI_TEXTS.changePasswordTitle}</h3>
        <div className="space-y-4">
          <InputGroup label={UI_TEXTS.currentPassword} name="currentPassword" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
          <InputGroup label={UI_TEXTS.newPassword} name="newPassword" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required placeholder="حداقل ۴ کاراکتر" />
          <InputGroup label={UI_TEXTS.confirmNewPassword} name="confirmPassword" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
          <button type="button" onClick={handleSubmit} disabled={isSubmitting} className="btn-primary px-6 py-2 rounded-md font-semibold disabled:opacity-60">
            {isSubmitting ? '...' : UI_TEXTS.saveChanges}
          </button>
        </div>
      </div>
    </div>
  );
};

const KycAdminPage: React.FC<{ onShowMessage: (type: 'success' | 'error' | 'info', text: string) => void }> = ({ onShowMessage }) => {
  const [users, setUsers] = useState<RegisteredUser[]>([]);
  const [selected, setSelected] = useState<RegisteredUser | null>(null);
  const [reason, setReason] = useState('');
  const [filter, setFilter] = useState<string>('همه');
  useEffect(() => { db.getUsers().then(setUsers); }, []);
  const filtered = useMemo(() => {
    if (filter === 'همه') return users.filter(u => u.kycStatus);
    return users.filter(u => u.kycStatus === filter);
  }, [users, filter]);
  const pendingCount = users.filter(u => u.kycStatus === 'در انتظار بررسی').length;
  const handleVerify = async (status: string) => {
    if (!selected) return;
    if (status === 'رد شده' && !reason.trim()) { onShowMessage('error', 'دلیل رد را وارد کنید.'); return; }
    const ok = await db.verifyKyc(selected.studentId, status as any, reason);
    if (ok) {
      onShowMessage('success', status === 'تأیید شده' ? 'هویت تأیید شد.' : 'هویت رد شد.');
      setUsers(prev => prev.map(u => u.studentId === selected.studentId ? { ...u, kycStatus: status as any, kycRejectionReason: reason } as any : u));
      setSelected(null);
      setReason('');
    } else {
      onShowMessage('error', UI_TEXTS.errorOccurred);
    }
  };
  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-irib-blue">{UI_TEXTS.kycQueueTitle} {pendingCount > 0 && <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full mr-2">{pendingCount} در انتظار</span>}</h2>
        <select value={filter} onChange={e => setFilter(e.target.value)} className="form-input text-sm">
          <option value="همه">همه</option>
          <option value="در انتظار بررسی">در انتظار بررسی</option>
          <option value="تأیید شده">تأیید شده</option>
          <option value="رد شده">رد شده</option>
        </select>
      </div>
      {filtered.length === 0 ? (
        <p className="text-center text-gray-500 py-10">{UI_TEXTS.kycNoQueue}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50"><tr><th className="th-cell">دانشجو</th><th className="th-cell">شماره دانشجویی</th><th className="th-cell">نوع مدرک</th><th className="th-cell">جمله</th><th className="th-cell">وضعیت</th><th className="th-cell">عملیات</th></tr></thead>
            <tbody>
              {filtered.map(u => (
                <tr key={u.studentId} className="hover:bg-gray-50">
                  <td className="td-cell">{u.fullName}</td>
                  <td className="td-cell font-mono">{u.studentId}</td>
                  <td className="td-cell">{u.kycIdDocKind === 'melli' ? 'کارت ملی' : u.kycIdDocKind === 'shenasnameh' ? 'شناسنامه' : '-'}</td>
                  <td className="td-cell text-xs max-w-[200px] truncate" title={u.kycSentenceText}>{u.kycSentenceText || '-'}</td>
                  <td className="td-cell"><span className={`px-2 py-0.5 rounded-full text-xs border ${u.kycStatus === 'تأیید شده' ? 'bg-green-100 text-green-700 border-green-300' : u.kycStatus === 'رد شده' ? 'bg-red-100 text-red-700 border-red-300' : 'bg-yellow-100 text-yellow-700 border-yellow-300'}`}>{u.kycStatus || '—'}</span></td>
                  <td className="td-cell"><button onClick={() => setSelected(u)} className="btn-primary px-3 py-1 rounded text-sm">بررسی</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <Modal isOpen={!!selected} onClose={() => setSelected(null)} title={`بررسی هویت — ${selected.fullName}`} size="3xl">
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-sm font-bold text-gray-700 mb-1">کارت دانشجویی</p>
                {selected.kycStudentCardFileName ? <img src={`/api/users/${encodeURIComponent(selected.studentId)}/kyc/studentCard`} alt="کارت دانشجویی" className="w-full rounded border max-h-64 object-contain bg-gray-50" /> : <p className="text-xs text-gray-500">فایلی موجود نیست</p>}
                <p className="text-xs text-gray-500 mt-1">{selected.kycStudentCardFileName || ''}</p>
              </div>
              <div>
                <p className="text-sm font-bold text-gray-700 mb-1">مدرک شناسایی ({selected.kycIdDocKind === 'melli' ? 'کارت ملی' : 'شناسنامه'})</p>
                {selected.kycIdDocFileName ? <img src={`/api/users/${encodeURIComponent(selected.studentId)}/kyc/idDoc`} alt="مدرک شناسایی" className="w-full rounded border max-h-64 object-contain bg-gray-50" /> : <p className="text-xs text-gray-500">فایلی موجود نیست</p>}
                <p className="text-xs text-gray-500 mt-1">{selected.kycIdDocFileName || ''}</p>
              </div>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-center">
              <p className="text-xs text-gray-500">جمله مورد انتظار</p>
              <p className="text-base font-black text-irib-blue">«{selected.kycSentenceText || '—'}»</p>
            </div>
            <div>
              <p className="text-sm font-bold text-gray-700 mb-1">ویدئوی احراز (۵-۱۰ ثانیه)</p>
              {selected.kycVideoFileName ? <video src={`/api/users/${encodeURIComponent(selected.studentId)}/kyc/video`} controls className="w-full rounded border bg-black max-h-64" /> : <p className="text-xs text-gray-500">ویدئویی موجود نیست</p>}
            </div>
            {selected.kycStatus === 'در انتظار بررسی' && (
              <div className="space-y-3 border-t pt-4">
                <label className="block text-sm font-medium text-gray-700">دلیل رد (در صورت رد)</label>
                <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} className="form-input w-full" placeholder="دلیل رد را بنویسید..." />
                <div className="flex gap-2">
                  <button onClick={() => handleVerify('تأیید شده')} className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-2 rounded-lg">{UI_TEXTS.kycApprove}</button>
                  <button onClick={() => handleVerify('رد شده')} className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold py-2 rounded-lg">{UI_TEXTS.kycReject}</button>
                </div>
              </div>
            )}
            {selected.kycStatus === 'رد شده' && selected.kycRejectionReason && (
              <div className="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-700">دلیل رد: {selected.kycRejectionReason}</div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};

const ReportsPage: React.FC<{ onShowMessage: (type: 'success' | 'error' | 'info', text: string) => void }> = ({ onShowMessage }) => {
  const [data, setData] = useState<ReportData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    db.getReports().then(d => {
      setData(d);
      setIsLoading(false);
    });
  }, []);

  const handleExport = () => {
    if (!data) return;
    const rows: string[] = [];
    rows.push('گزارش سامانه اجاره تجهیزات - ' + new Date().toLocaleDateString('fa-IR'));
    rows.push('');
    rows.push('شاخص,مقدار');
    rows.push(`کل درخواست‌ها,${data.totalRequests}`);
    rows.push(`در انتظار بررسی,${data.pendingCount}`);
    rows.push(`در حال اجاره,${data.activeRentals}`);
    Object.entries(data.byStatus).forEach(([s, c]) => rows.push(`وضعیت: ${s},${c}`));
    Object.entries(data.byType || {}).forEach(([t, c]) => rows.push(`مسیر: ${t},${c}`));
    rows.push(`تعداد دانشجویان,${data.totalStudents}`);
    rows.push(`نرخ خسارت,${data.damageRate}%`);
    rows.push(`تعداد دیرکردها,${data.lateCount}`);
    rows.push(`جمع جرایم (تومان),${data.totalPenalty}`);
    rows.push('');
    rows.push('پرکاربردترین تجهیزات,تعداد استفاده');
    data.topEquipment.forEach(e => rows.push(`${e.name.replace(/,/g, '،')},${e.count}`));
    rows.push('');
    rows.push('ماه,تعداد درخواست');
    data.monthly.forEach(m => rows.push(`${m.month},${m.count}`));

    const csv = '\uFEFF' + rows.join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rooya-report-${new Date().toISOString().substring(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onShowMessage('success', 'فایل گزارش دانلود شد.');
  };

  if (isLoading) {
    return <div className="bg-white p-10 rounded-lg shadow-xl text-center text-gray-500">در حال بارگذاری گزارش‌ها...</div>;
  }
  if (!data) {
    return <div className="bg-white p-10 rounded-lg shadow-xl text-center text-gray-500">{UI_TEXTS.errorOccurred}</div>;
  }

  const maxMonthly = Math.max(...data.monthly.map(m => m.count), 1);
  const maxUsage = Math.max(...data.topEquipment.map(e => e.count), 1);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-3">
        <h2 className="text-2xl font-bold text-irib-blue">{UI_TEXTS.reportsTitle}</h2>
        <button onClick={handleExport} className="btn-primary px-4 py-2 rounded-md flex items-center">
          <DocumentArrowDownIcon className="w-5 h-5 ml-2" /> {UI_TEXTS.exportExcel}
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <StatCard label={UI_TEXTS.totalRequestsLabel} value={String(data.totalRequests)} />
        <StatCard label={UI_TEXTS.pendingRequestsLabel} value={String(data.pendingCount)} />
        <StatCard label={UI_TEXTS.activeRentalsLabel} value={String(data.activeRentals)} />
        <StatCard label={UI_TEXTS.damageRateLabel} value={`${data.damageRate}%`} highlight={data.damageRate > 0} />
        <StatCard label={UI_TEXTS.totalPenaltiesLabel} value={data.totalPenalty.toLocaleString('fa-IR')} highlight={data.totalPenalty > 0} />
      </div>

      {data.byType && Object.keys(data.byType).length > 0 && (
        <div className="bg-white p-6 rounded-lg shadow-xl">
          <h3 className="text-lg font-bold text-irib-blue mb-4">{UI_TEXTS.requestTypeTitle}</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Object.entries(data.byType).map(([t, c]) => (
              <div key={t} className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-center">
                <p className="text-2xl font-black text-irib-blue">{Number(c).toLocaleString('fa-IR')}</p>
                <p className="text-xs text-gray-600 mt-1">{t}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-lg shadow-xl">
          <h3 className="text-lg font-bold text-irib-blue mb-4">{UI_TEXTS.topEquipmentLabel}</h3>
          {data.topEquipment.length === 0 ? (
            <p className="text-gray-500 text-sm text-center py-6">{UI_TEXTS.noReportsData}</p>
          ) : (
            <div className="space-y-3">
              {data.topEquipment.slice(0, 8).map(e => (
                <div key={e.id}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-700">{e.name}</span>
                    <span className="font-semibold text-irib-blue">{e.count.toLocaleString('fa-IR')}</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-irib-blue rounded-full" style={{ width: `${Math.round((e.count / maxUsage) * 100)}%` }}></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white p-6 rounded-lg shadow-xl">
          <h3 className="text-lg font-bold text-irib-blue mb-4">{UI_TEXTS.monthlyUsageLabel}</h3>
          <div className="flex items-end justify-between gap-2 h-48">
            {data.monthly.map(m => (
              <div key={m.month} className="flex flex-col items-center flex-1">
                <span className="text-xs text-gray-600 mb-1">{m.count || ''}</span>
                <div
                  className="w-full bg-irib-blue/80 hover:bg-irib-blue transition-colors rounded-t-md"
                  style={{ height: `${Math.max(Math.round((m.count / maxMonthly) * 100), m.count ? 6 : 2)}%` }}
                  title={`${m.month}: ${m.count}`}
                ></div>
                <span className="text-[10px] text-gray-400 mt-1 whitespace-nowrap">{m.month.substring(5)}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-3">دیرکرد ثبت‌شده: <b>{data.lateCount.toLocaleString('fa-IR')}</b> مورد</p>
        </div>
      </div>
    </div>
  );
};

const StatCard: React.FC<{ label: string; value: string; highlight?: boolean }> = ({ label, value, highlight }) => (
  <div className={`bg-white p-4 rounded-lg shadow-md border-r-4 ${highlight ? 'border-red-500' : 'border-irib-blue'}`}>
    <p className="text-xs text-gray-500">{label}</p>
    <p className={`text-xl font-bold mt-1 ${highlight ? 'text-red-600' : 'text-irib-blue'}`}>{value}</p>
  </div>
);

const TechEquipmentPanel: React.FC<{
  equipment: Equipment[];
  onShowMessage: (type: 'success' | 'error' | 'info', text: string) => void;
  onDataChanged: () => Promise<void>;
}> = ({ equipment, onShowMessage, onDataChanged }) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleSetStatus = async (eq: Equipment, status: Equipment['status']) => {
    setBusyId(eq.id);
    try {
      const ok = await db.setEquipmentStatus(eq.id, status);
      if (ok) {
        onShowMessage('success', UI_TEXTS.statusUpdatedSuccessfully);
        await onDataChanged();
      } else {
        onShowMessage('error', UI_TEXTS.errorOccurred);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-xl">
      <h2 className="text-2xl font-bold text-irib-blue mb-2">{UI_TEXTS.techEquipmentTitle}</h2>
      <p className="text-sm text-gray-500 mb-6">می‌توانید تجهیزات معیوب را به تعمیر ارسال کنید و پس از رفع نقص، سلامت آن‌ها را تأیید کنید.</p>
      <div className="overflow-x-auto custom-scroll">
        <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="th-cell">{UI_TEXTS.assetNumber}</th>
              <th className="th-cell">{UI_TEXTS.equipmentName}</th>
              <th className="th-cell">{UI_TEXTS.status}</th>
              <th className="th-cell">{UI_TEXTS.actions}</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {equipment.map(eq => (
              <tr key={eq.id} className="hover:bg-gray-50 transition-colors">
                <td className="td-cell font-mono">{eq.assetNumber}</td>
                <td className="td-cell">{eq.name}</td>
                <td className="td-cell"><StatusBadge status={eq.status} /></td>
                <td className="td-cell space-x-1 space-x-reverse whitespace-nowrap">
                  {busyId === eq.id ? (
                    <span className="text-xs text-gray-400">...</span>
                  ) : (
                    <>
                      {eq.status !== EquipmentStatus.Maintenance && (
                        <button onClick={() => handleSetStatus(eq, EquipmentStatus.Maintenance)} className="btn-sm bg-orange-500 hover:bg-orange-600">
                          {UI_TEXTS.sendToMaintenance}
                        </button>
                      )}
                      {eq.status === EquipmentStatus.Maintenance && (
                        <button onClick={() => handleSetStatus(eq, EquipmentStatus.Available)} className="btn-sm bg-green-500 hover:bg-green-600">
                          <CheckCircleIcon className="w-4 h-4 ml-1" />{UI_TEXTS.markHealthy}
                        </button>
                      )}
                      {eq.status === EquipmentStatus.Available && (
                        <span className="text-xs text-gray-400">آماده امانت‌دهی</span>
                      )}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {equipment.length === 0 && <p className="text-center text-gray-500 py-10">{UI_TEXTS.noEquipmentFound}</p>}
      </div>
    </div>
  );
};

const StatusBadge: React.FC<{ status: RequestStatus | EquipmentStatus }> = ({ status }) => {
  let colorClasses = '';
  switch (status) {
    case RequestStatus.Approved:
    case EquipmentStatus.Available:
      colorClasses = 'bg-green-100 text-green-700 border-green-300'; break;
    case RequestStatus.Pending:
      colorClasses = 'bg-yellow-100 text-yellow-700 border-yellow-300'; break;
    case RequestStatus.Rejected:
    case RequestStatus.Cancelled:
      colorClasses = 'bg-red-100 text-red-700 border-red-300'; break;
    case RequestStatus.Delivered:
    case EquipmentStatus.Rented:
      colorClasses = 'bg-blue-100 text-blue-700 border-blue-300'; break;
    case RequestStatus.Returned:
      colorClasses = 'bg-indigo-100 text-indigo-700 border-indigo-300'; break;
    case EquipmentStatus.Maintenance:
      colorClasses = 'bg-orange-100 text-orange-700 border-orange-300'; break;
    default: colorClasses = 'bg-gray-100 text-gray-700 border-gray-300';
  }
  return <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${colorClasses}`}>{status}</span>;
};


const RequestDetailsModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  request: RentalRequest;
  equipmentList: Equipment[];
  userRole: UserRole;
  onUpdateRequestStatus?: (requestId: string, newStatus: RequestStatus, notes?: string, actualStart?: string, actualEnd?: string, patch?: { deliveryItems?: ChecklistItem[]; returnItems?: ChecklistItem[] }) => void;
  onUpdatePenalties?: (requestId: string, penalties: Penalty[]) => void;
}> = ({ isOpen, onClose, request, equipmentList, userRole, onUpdateRequestStatus, onUpdatePenalties }) => {
  const [adminNotes, setAdminNotes] = useState(request.notesByAdmin || '');
  const [actualStartDate, setActualStartDate] = useState(request.actualStartDate ? request.actualStartDate.substring(0,10) : '');
  const [actualEndDate, setActualEndDate] = useState(request.actualEndDate ? request.actualEndDate.substring(0,10) : '');
  const [newPenaltyType, setNewPenaltyType] = useState<'خسارت' | 'دیرکرد'>('خسارت');
  const [newPenaltyDesc, setNewPenaltyDesc] = useState('');
  const [newPenaltyAmount, setNewPenaltyAmount] = useState('');

  useEffect(() => {
    setAdminNotes(request.notesByAdmin || '');
    setActualStartDate(request.actualStartDate ? request.actualStartDate.substring(0,10) : '');
    setActualEndDate(request.actualEndDate ? request.actualEndDate.substring(0,10) : '');
    setNewPenaltyDesc('');
    setNewPenaltyAmount('');
  }, [request]);

  const totalPenalties = (request.penalties || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);

  const handleAddPenalty = () => {
    if (!onUpdatePenalties) return;
    const amount = Number(newPenaltyAmount);
    if (!newPenaltyDesc.trim() || !amount || amount <= 0) return;
    const entry: Penalty = { type: newPenaltyType, description: newPenaltyDesc.trim(), amount, date: new Date().toISOString() };
    onUpdatePenalties(request.id, [...(request.penalties || []), entry]);
  };

  const handleRemovePenalty = (idx: number) => {
    if (!onUpdatePenalties) return;
    onUpdatePenalties(request.id, (request.penalties || []).filter((_, i) => i !== idx));
  };

  const getFullEquipmentDetails = (id: string): Equipment | undefined => {
    return equipmentList.find(eq => eq.id === id);
  };
  
  const handleAdminStatusUpdate = (newStatus: RequestStatus) => {
    if (onUpdateRequestStatus) {
        let startIso = actualStartDate ? new Date(actualStartDate).toISOString() : undefined;
        let endIso = actualEndDate ? new Date(actualEndDate).toISOString() : undefined;
        
        // If marking as delivered and no actual start date, set it to today
        if (newStatus === RequestStatus.Delivered && !startIso) {
            startIso = new Date().toISOString();
            setActualStartDate(startIso.substring(0,10)); // also update local state for UI consistency if modal stays open
        }
        // If marking as returned and no actual end date, set it to today
        if (newStatus === RequestStatus.Returned && !endIso) {
            endIso = new Date().toISOString();
            setActualEndDate(endIso.substring(0,10)); // also update local state
        }
        onUpdateRequestStatus(request.id, newStatus, adminNotes, startIso, endIso);
        // onClose(); // Potentially close modal after action, or let AdminDashboard's modal handle it.
        // For now, let AdminDashboard's confirmation modal handle the close.
    }
  };

  const commitmentFileUrl = useMemo(() => {
    if (request.commitmentLetterFile) {
        try {
            return URL.createObjectURL(request.commitmentLetterFile);
        } catch (e) { console.error("Error creating object URL for commitment letter", e); return null; }
    }
    return request.commitmentLetterFileName ? `/api/files/commitment/${encodeURIComponent(request.id)}` : null;
  }, [request.commitmentLetterFile, request.commitmentLetterFileName, request.id]);

  useEffect(() => { // Cleanup object URL
    return () => {
        if (commitmentFileUrl) {
            URL.revokeObjectURL(commitmentFileUrl);
        }
    };
  }, [commitmentFileUrl]);


  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`جزئیات درخواست ${request.id.substring(0,8)}...`} size="3xl">
      <div className="space-y-6">
        {/* Student and Project Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 p-4 border rounded-md bg-gray-50">
          <InfoItem label={UI_TEXTS.fullName} value={request.studentName} />
          <InfoItem label={UI_TEXTS.studentNumber} value={request.studentId} />
          <InfoItem label={UI_TEXTS.department} value={request.department} />
          <InfoItem label={UI_TEXTS.contactNumber} value={request.contactNumber} />
          <InfoItem label={UI_TEXTS.email} value={request.email} />
          {request.projectTitle && <InfoItem label={UI_TEXTS.projectTitle} value={request.projectTitle} />}
          <InfoItem label={UI_TEXTS.requestDate} value={formatDateForDisplay(request.requestDate)} />
          <InfoItem label={UI_TEXTS.status} value={<StatusBadge status={request.status} />} />
        </div>

        {/* Request Type & Docs */}
        {(request.requestType || request.planCode || request.professorName || request.eventOrgName || request.supportingDocFileName || request.culturalApprovalFileName) && (
          <div className="p-4 border rounded-md bg-gray-50">
            <h4 className="text-md font-semibold text-irib-blue mb-2">{UI_TEXTS.requestTypeTitle}</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
              {request.requestType && <InfoItem label={UI_TEXTS.requestTypeTitle} value={request.requestType} />}
              {request.planCode && <InfoItem label={UI_TEXTS.planCodeLabel} value={request.planCode} />}
              {request.professorName && <InfoItem label={UI_TEXTS.professorNameLabel} value={request.professorName} />}
              {request.courseName && <InfoItem label={UI_TEXTS.courseNameLabel} value={request.courseName} />}
              {request.eventOrgName && <InfoItem label={UI_TEXTS.eventOrgLabel} value={request.eventOrgName} />}
              {request.supportingDocFileName && (
                <InfoItem label={request.requestType === RequestType.Event ? UI_TEXTS.eventLetterLabel : request.requestType === RequestType.ClassProject ? UI_TEXTS.professorDocLabel : UI_TEXTS.planDocLabel} value={
                  <a href={`/api/files/supporting-doc/${encodeURIComponent(request.id)}`} target="_blank" rel="noopener noreferrer" className="text-irib-blue hover:underline font-medium flex items-center">
                    <DocumentArrowDownIcon className="w-5 h-5 ml-1" /> {request.supportingDocFileName}
                  </a>
                } />
              )}
              {request.culturalApprovalFileName && (
                <InfoItem label={UI_TEXTS.culturalApprovalLabel} value={
                  <a href={`/api/files/cultural-approval/${encodeURIComponent(request.id)}`} target="_blank" rel="noopener noreferrer" className="text-irib-blue hover:underline font-medium flex items-center">
                    <DocumentArrowDownIcon className="w-5 h-5 ml-1" /> {request.culturalApprovalFileName}
                  </a>
                } />
              )}
            </div>
          </div>
        )}

        {/* Rental Period */}
        <div className="p-4 border rounded-md bg-gray-50">
            <h4 className="text-md font-semibold text-irib-blue mb-2">{UI_TEXTS.rentalPeriod}</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2">
                <InfoItem label={UI_TEXTS.proposedStartDate} value={formatDateForDisplay(request.proposedStartDate)} />
                <InfoItem label={UI_TEXTS.proposedEndDate} value={formatDateForDisplay(request.proposedEndDate)} />
                { (request.actualStartDate || (userRole === UserRole.Admin && (request.status === RequestStatus.Approved || request.status === RequestStatus.Delivered || request.status === RequestStatus.Returned))) &&
                    <EditableDateItem
                        label={UI_TEXTS.actualStartDate}
                        value={actualStartDate}
                        onChange={setActualStartDate}
                        isEditable={userRole === UserRole.Admin && (request.status === RequestStatus.Approved || request.status === RequestStatus.Delivered)}
                    />
                }
                { (request.actualEndDate || (userRole === UserRole.Admin && (request.status === RequestStatus.Delivered || request.status === RequestStatus.Returned))) &&
                    <EditableDateItem
                        label={UI_TEXTS.actualEndDate}
                        value={actualEndDate}
                        onChange={setActualEndDate}
                        isEditable={userRole === UserRole.Admin && request.status === RequestStatus.Delivered}
                    />
                }
            </div>
        </div>

        {/* Requested Equipment */}
        <div className="p-4 border rounded-md bg-gray-50">
          <h4 className="text-md font-semibold text-irib-blue mb-2">{UI_TEXTS.equipmentRequested}</h4>
          <ul className="divide-y divide-gray-200">
            {request.requestedEquipment.map(selEq => {
              const eqDetails = getFullEquipmentDetails(selEq.id);
              return (
                <li key={selEq.id} className="py-2">
                  <p className="font-medium text-gray-800">{selEq.name}</p>
                  {eqDetails && <p className="text-xs text-gray-500">{eqDetails.brand} {eqDetails.model} (اموال: {eqDetails.assetNumber})</p>}
                </li>
              );
            })}
          </ul>
        </div>
        
        {/* Commitment Letter */}
        {(request.commitmentLetterFileName || commitmentFileUrl) && (
            <div className="p-4 border rounded-md bg-gray-50">
                 <h4 className="text-md font-semibold text-irib-blue mb-2">{UI_TEXTS.commitmentLetter}</h4>
                  {commitmentFileUrl ? (
                    <a href={commitmentFileUrl} target="_blank" rel="noopener noreferrer" className="text-irib-blue hover:underline font-medium flex items-center">
                        <DocumentArrowDownIcon className="w-5 h-5 ml-1"/> {request.commitmentLetterFileName || UI_TEXTS.viewUploadedForm}
                    </a>
                  ) : null}
            </div>
        )}


        {/* Delivery / Return Checklists */}
        {((request.deliveryItems && request.deliveryItems.length > 0) || (request.returnItems && request.returnItems.length > 0)) && (
          <div className="p-4 border rounded-md bg-gray-50 space-y-4">
            <h4 className="text-md font-semibold text-irib-blue mb-2">{UI_TEXTS.deliveryChecklist} / {UI_TEXTS.returnChecklist}</h4>
            {request.deliveryItems && request.deliveryItems.length > 0 && (
              <ChecklistTable title={UI_TEXTS.deliveryChecklist} items={request.deliveryItems} />
            )}
            {request.returnItems && request.returnItems.length > 0 && (
              <ChecklistTable title={UI_TEXTS.returnChecklist} items={request.returnItems} />
            )}
          </div>
        )}

        {/* Penalties */}
        {(request.penalties || []).length > 0 || (userRole === UserRole.Admin && onUpdatePenalties) ? (
          <div className="p-4 border rounded-md bg-gray-50">
            <div className="flex justify-between items-center mb-2">
              <h4 className="text-md font-semibold text-irib-blue">{UI_TEXTS.penaltiesTitle}</h4>
              {totalPenalties > 0 && (
                <span className="text-sm font-bold text-red-600">جمع: {totalPenalties.toLocaleString('fa-IR')} تومان</span>
              )}
            </div>
            {(request.penalties || []).length > 0 ? (
              <ul className="divide-y divide-gray-200 mb-3">
                {request.penalties!.map((p, idx) => (
                  <li key={idx} className="py-2 flex justify-between items-center gap-2">
                    <div>
                      <span className={`text-xs px-2 py-0.5 rounded-full border mr-1 ${p.type === 'خسارت' ? 'bg-red-100 text-red-700 border-red-300' : 'bg-orange-100 text-orange-700 border-orange-300'}`}>{p.type}</span>
                      <span className="text-sm text-gray-800">{p.description}</span>
                      <span className="block text-xs text-gray-400">{formatDateForDisplay(p.date)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-gray-700 whitespace-nowrap">{p.amount.toLocaleString('fa-IR')} تومان</span>
                      {userRole === UserRole.Admin && onUpdatePenalties && (
                        <button onClick={() => handleRemovePenalty(idx)} className="btn-icon text-red-500 hover:text-red-700" title="حذف"><XCircleIcon /></button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-500 mb-3">جریمه‌ای ثبت نشده است.</p>
            )}
            {userRole === UserRole.Admin && onUpdatePenalties && (
              <div className="border-t border-gray-200 pt-3 grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">{UI_TEXTS.penaltyTypeLabel}</label>
                  <select value={newPenaltyType} onChange={(e) => setNewPenaltyType(e.target.value as 'خسارت' | 'دیرکرد')} className="form-input text-sm py-1.5">
                    <option value="خسارت">{UI_TEXTS.penaltyDamage}</option>
                    <option value="دیرکرد">{UI_TEXTS.penaltyLate}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">{UI_TEXTS.penaltyDescriptionLabel}</label>
                  <input type="text" value={newPenaltyDesc} onChange={(e) => setNewPenaltyDesc(e.target.value)} placeholder="شرح خسارت/دیرکرد" className="form-input text-sm py-1.5" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">{UI_TEXTS.amountLabel}</label>
                  <input type="number" min="0" value={newPenaltyAmount} onChange={(e) => setNewPenaltyAmount(e.target.value)} className="form-input text-sm py-1.5" />
                </div>
                <button onClick={handleAddPenalty} disabled={!newPenaltyDesc.trim() || !(Number(newPenaltyAmount) > 0)} className="btn-sm bg-irib-blue hover:bg-blue-800 disabled:opacity-50">
                  {UI_TEXTS.addPenaltyAction}
                </button>
              </div>
            )}
          </div>
        ) : null}

        {/* Notes */}
        {(request.notesByStudent || request.notesByAdmin || userRole === UserRole.Admin) && (
          <div className="p-4 border rounded-md bg-gray-50">
             <h4 className="text-md font-semibold text-irib-blue mb-2">یادداشت‌ها</h4>
            {request.notesByStudent && <InfoItem label="یادداشت دانشجو" value={request.notesByStudent} isBlock />}
            {userRole === UserRole.Admin ? (
              <div className="mt-2">
                <label htmlFor="adminNotesModalDetails" className="block text-sm font-medium text-gray-700 mb-1">{UI_TEXTS.adminNotes}</label>
                <textarea
                  id="adminNotesModalDetails"
                  rows={3}
                  className="form-input"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="توضیحات لازم را وارد کنید..."
                />
              </div>
            ) : request.notesByAdmin && <InfoItem label={UI_TEXTS.adminNotes} value={request.notesByAdmin} isBlock />}
          </div>
        )}
        
        {/* Request History */}
        {request.history && request.history.length > 0 && (
            <div className="p-4 border rounded-md bg-gray-50">
                <h4 className="text-md font-semibold text-irib-blue mb-2">{UI_TEXTS.requestHistory}</h4>
                <ul className="space-y-2">
                    {request.history.slice().sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map((entry, index) => (
                        <li key={index} className="text-xs text-gray-600 border-r-2 pr-2 border-irib-blue">
                           <span className="font-semibold">{entry.status}</span> توسط {entry.changedBy} در {formatDateForDisplay(entry.date)}
                           {entry.notes && <p className="italic text-gray-500 pl-2">- {entry.notes}</p>}
                        </li>
                    ))}
                </ul>
            </div>
        )}


        {/* Admin Actions */}
        {userRole === UserRole.Admin && onUpdateRequestStatus && (
          <div className="pt-4 mt-4 border-t border-gray-200 flex flex-wrap gap-2 justify-end">
            {request.status === RequestStatus.Pending && (
              <>
                <button onClick={() => handleAdminStatusUpdate(RequestStatus.Approved)} className="btn-sm bg-green-500 hover:bg-green-600"><CheckCircleIcon className="w-4 h-4 ml-1"/>{UI_TEXTS.confirm}</button>
                <button onClick={() => handleAdminStatusUpdate(RequestStatus.Rejected)} className="btn-sm bg-red-500 hover:bg-red-600"><XCircleIcon className="w-4 h-4 ml-1"/>{UI_TEXTS.reject}</button>
              </>
            )}
            {request.status === RequestStatus.Approved && (
              <button onClick={() => handleAdminStatusUpdate(RequestStatus.Delivered)} className="btn-sm bg-blue-500 hover:bg-blue-600"><ArrowUpTrayIcon className="w-4 h-4 ml-1 transform rotate-90"/>{UI_TEXTS.markDelivered}</button>
            )}
            {request.status === RequestStatus.Delivered && (
              <button onClick={() => handleAdminStatusUpdate(RequestStatus.Returned)} className="btn-sm bg-indigo-500 hover:bg-indigo-600"><DocumentArrowDownIcon className="w-4 h-4 ml-1 transform -rotate-90"/>{UI_TEXTS.markReturned}</button>
            )}
             {/* Allow saving notes or dates even if status is not changing */}
             <button onClick={() => handleAdminStatusUpdate(request.status)} className="btn-sm bg-gray-500 hover:bg-gray-600">{UI_TEXTS.saveChanges} (یادداشت/تاریخ)</button>
          </div>
        )}
      </div>
    </Modal>
  );
};

const ChecklistTable: React.FC<{ title: string; items: ChecklistItem[] }> = ({ title, items }) => (
  <div>
    <p className="text-xs font-semibold text-gray-500 mb-1">{title}</p>
    <table className="min-w-full text-sm border border-gray-200 rounded">
      <thead className="bg-gray-100">
        <tr>
          <th className="th-cell">تجهیز</th>
          <th className="th-cell">{UI_TEXTS.serialNumberLabel}</th>
          <th className="th-cell">{UI_TEXTS.conditionLabel}</th>
          <th className="th-cell">{UI_TEXTS.accessoriesLabel}</th>
          <th className="th-cell">توضیحات</th>
        </tr>
      </thead>
      <tbody className="bg-white divide-y divide-gray-200">
        {items.map((it, idx) => (
          <tr key={it.id + '-' + idx}>
            <td className="td-cell">{it.name}</td>
            <td className="td-cell font-mono">{it.unitSerial || '-'}</td>
            <td className={`td-cell ${it.condition !== 'سالم' ? 'text-red-600 font-semibold' : 'text-green-600'}`}>{it.condition}</td>
            <td className="td-cell whitespace-normal">{it.accessories || '-'}</td>
            <td className="td-cell whitespace-normal">{it.notes || '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const InfoItem: React.FC<{ label: string; value: string | React.ReactNode; isBlock?: boolean }> = ({ label, value, isBlock }) => (
  <div className={isBlock ? "col-span-1 md:col-span-2" : ""}>
    <p className="text-sm font-medium text-gray-500">{label}:</p>
    {typeof value === 'string' ? <p className="text-sm text-gray-800 break-words">{value}</p> : <div className="text-sm text-gray-800">{value}</div>}
  </div>
);

const EditableDateItem: React.FC<{label: string, value: string, onChange: (val: string) => void, isEditable: boolean}> = ({label, value, onChange, isEditable}) => (
    <div>
        <label className="block text-sm font-medium text-gray-500">{label}:</label>
        {isEditable ? (
            <input
                type="date"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="form-input text-sm p-1"
            />
        ) : (
            <p className="text-sm text-gray-800">{value ? formatDateForDisplay(new Date(value).toISOString()) : '-'}</p>
        )}
    </div>
);


const rootElement = document.getElementById('root');
if (rootElement) {
  const root = createRoot(rootElement);
  root.render(<ErrorBoundary><App /></ErrorBoundary>);
}

// Add global styles for form inputs for consistency
const globalFormStyles = document.createElement('style');
globalFormStyles.textContent = `
  .form-input {
    display: block;
    width: 100%;
    padding: 0.75rem;
    font-size: 0.875rem;
    line-height: 1.25rem;
    color: #1f2937; /* gray-800 */
    background-color: #fff;
    background-clip: padding-box;
    border: 1px solid #d1d5db; /* gray-300 */
    appearance: none;
    border-radius: 0.375rem; /* rounded-md */
    box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
    transition: border-color 0.15s ease-in-out, box-shadow 0.15s ease-in-out;
  }
  .form-input:focus {
    outline: 2px solid transparent;
    outline-offset: 2px;
    border-color: ${IRIB_BLUE};
    box-shadow: 0 0 0 0.2rem rgba(0, 82, 155, 0.25); /* IRIB Blue focus ring */
  }
  .th-cell {
    padding: 0.75rem 1rem;
    text-align: right;
    font-size: 0.75rem; /* text-xs */
    font-weight: 500; /* font-medium */
    color: #6b7280; /* text-gray-500 */
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .td-cell {
    padding: 0.75rem 1rem;
    font-size: 0.875rem; /* text-sm */
    color: #374151; /* text-gray-700 */
    white-space: nowrap;
  }
  .btn-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0.375rem; /* p-1.5 */
    border-radius: 0.375rem; /* rounded-md */
    transition: background-color 0.15s ease-in-out;
  }
  .btn-icon svg {
    width: 1.25rem; /* w-5 */
    height: 1.25rem; /* h-5 */
  }
  .btn-sm {
    display: inline-flex;
    align-items: center;
    padding: 0.5rem 0.75rem; /* px-3 py-2 */
    font-size: 0.75rem; /* text-xs */
    font-weight: 500;
    border-radius: 0.375rem; /* rounded-md */
    color: white;
    transition: background-color 0.2s;
  }
  .scrollbar-none { scrollbar-width: none; -ms-overflow-style: none; }
  .scrollbar-none::-webkit-scrollbar { display: none; }
  .react-modern-calendar-datepicker { direction: rtl; }
  .responsive-calendar .Calendar__monthYearContainer { display: flex; flex-direction: column-reverse; align-items: center;}
`;
document.head.appendChild(globalFormStyles);
