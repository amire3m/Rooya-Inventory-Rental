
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
  Equipment, EquipmentStatus, EquipmentType, RentalRequest, RequestStatus, UserRole, SelectedEquipmentInfo, DateRange as AppDateRange, RegisteredUser
} from './types';
import {
  INITIAL_EQUIPMENT, INITIAL_RENTAL_REQUESTS, UI_TEXTS, ROUTES, APP_NAME, ORG_NAME, IRIB_BLUE
} from './constants';
import {
  HomeIcon, ListIcon, PlusCircleIcon, UserCircleIcon, AdminIcon, LoginIcon, LogoutIcon, EditIcon, DeleteIcon,
  CheckCircleIcon, XCircleIcon, DocumentArrowDownIcon, ArrowUpTrayIcon, EyeIcon, CalendarDaysIcon, InformationCircleIcon,
  ChevronDownIcon, SearchIcon
} from './components/icons';
import Modal from './components/Modal';
import TemplateEditorComponent from './components/TemplateEditor';
import { generateCommitmentLetterPDF } from './services/pdfService';
import { vazirmatnFontBase64, vazirmatnBoldBase64 } from './services/fontData';
import { db } from './services/db';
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
  return routes.includes(path as any) ? path : ROUTES.HOME;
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

  // Load data from Supabase on mount
  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      const [users, eq, reqs] = await Promise.all([
        db.getUsers(),
        db.getEquipment(),
        db.getRequests(),
      ]);
      setRegisteredUsers(users);
      setEquipment(eq);
      setRentalRequests(reqs);
      setIsLoading(false);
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
      if (routes.includes(route as any)) {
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
    if (user.role === UserRole.Admin) {
      navigate(ROUTES.ADMIN_DASHBOARD);
    } else {
      navigate(ROUTES.STUDENT_DASHBOARD);
    }
    return true;
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('currentUser');
    navigate(ROUTES.LOGIN);
  };

  const showMessage = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setSystemMessage({ type, text });
  }, []);

  const studentRequests = useMemo(() => rentalRequests.filter(req => req.studentId === 'current_student_placeholder_id'), [rentalRequests]); // Placeholder ID
  const pendingAdminRequestsCount = useMemo(() => rentalRequests.filter(req => req.status === RequestStatus.Pending).length, [rentalRequests]);

  const handleUpdateRequestStatus = async (requestId: string, newStatus: RequestStatus, adminNotes?: string, actualStartDate?: string, actualEndDate?: string) => {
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
                    history: [...(req.history || []), newHistoryEntry]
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

    // Save to Supabase
    if (updatedRequest) {
        await db.updateRequest(updatedRequest);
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
        // Save equipment changes to Supabase
        for (const eq of newEquipment) {
            const change = equipmentChanges.find(c => c.id === eq.id);
            if (change) {
                await db.updateEquipment(eq);
            }
        }
    }
    showMessage('success', UI_TEXTS.statusUpdatedSuccessfully);
  };


  const renderHeader = () => {
    const userRole = currentUser ? currentUser.role : null;
    return (
    <header className="bg-irib-blue text-white p-4 shadow-lg fixed top-0 left-0 right-0 z-40">
      <div className="container mx-auto flex justify-between items-center">
        <div className="flex items-center">
           <img src="/tolid.png" alt="لوگو" className="h-10 w-auto mr-3" style={{ filter: 'brightness(0) invert(1)' }}/>
          <div>
            <h1 className="text-xl font-bold">{UI_TEXTS.appName}</h1>
            <p className="text-sm">{UI_TEXTS.orgName}</p>
          </div>
        </div>
        <nav className="flex items-center space-x-4 space-x-reverse">
          {currentUser && (
            <>
              <span className="text-sm ml-4 hidden md:inline">خوش آمدید، {currentUser.fullName}</span>
              <button onClick={() => navigate(ROUTES.HOME)} className="hover:text-gray-300 px-3 py-2 rounded-md flex items-center"><HomeIcon className="w-5 h-5 ml-1" /> صفحه اصلی</button>
              <button onClick={() => navigate(ROUTES.EQUIPMENT_LIST)} className="hover:text-gray-300 px-3 py-2 rounded-md flex items-center"><ListIcon className="w-5 h-5 ml-1" /> لیست تجهیزات</button>
              {userRole === UserRole.Student && (
                <>
                  <button onClick={() => navigate(ROUTES.STUDENT_REQUEST)} className="hover:text-gray-300 px-3 py-2 rounded-md flex items-center"><PlusCircleIcon className="w-5 h-5 ml-1" /> ثبت درخواست</button>
                  <button onClick={() => navigate(ROUTES.STUDENT_DASHBOARD)} className="hover:text-gray-300 px-3 py-2 rounded-md flex items-center"><UserCircleIcon className="w-5 h-5 ml-1" /> پنل دانشجو</button>
                </>
              )}
              {userRole === UserRole.Admin && (
                <>
                  <button onClick={() => navigate(ROUTES.ADMIN_DASHBOARD)} className="hover:text-gray-300 px-3 py-2 rounded-md flex items-center relative">
                    <AdminIcon className="w-5 h-5 ml-1" /> پنل ادمین
                    {pendingAdminRequestsCount > 0 && (
                       <span className="absolute top-0 right-0 inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-red-100 bg-red-600 rounded-full transform translate-x-1/2 -translate-y-1/2">
                         {pendingAdminRequestsCount}
                       </span>
                    )}
                  </button>
                  <button onClick={() => navigate(ROUTES.ADMIN_EQUIPMENT)} className="hover:text-gray-300 px-3 py-2 rounded-md flex items-center"><EditIcon className="w-5 h-5 ml-1" /> مدیریت تجهیزات</button>
                  <button onClick={() => navigate(ROUTES.ADMIN_TEMPLATE)} className="hover:text-gray-300 px-3 py-2 rounded-md flex items-center"><DocumentArrowDownIcon className="w-5 h-5 ml-1" /> ویرایش تعهدنامه</button>
                </>
              )}
              <button onClick={handleLogout} className="bg-red-500 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-md flex items-center"><LogoutIcon className="w-5 h-5 ml-1" /> {UI_TEXTS.logout}</button>
            </>
          )}
          {!currentUser && currentRoute !== ROUTES.LOGIN && (
            <button onClick={() => navigate(ROUTES.LOGIN)} className="bg-green-500 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-md flex items-center"><LoginIcon className="w-5 h-5 ml-1" /> ورود / ثبت‌نام</button>
          )}
        </nav>
      </div>
    </header>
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

    const guestRoutes = [ROUTES.HOME, ROUTES.LOGIN, ROUTES.REGISTER, ROUTES.EQUIPMENT_LIST];
    if (!currentUser && !guestRoutes.includes(currentRoute)) {
        navigate(ROUTES.LOGIN);
        return <LoginPage onLogin={handleLogin} onNavigate={navigate} />;
    }

    switch (currentRoute) {
      case ROUTES.HOME:
        return <HomePage onNavigate={navigate} currentUser={currentUser}/>;
      case ROUTES.LOGIN:
        return <LoginPage onLogin={handleLogin} onNavigate={navigate} />;
      case ROUTES.REGISTER:
        return <RegisterPage registeredUsers={registeredUsers} onRegister={async (user) => {
          await db.addUser(user);
          setRegisteredUsers(prev => [...prev, user]);
          showMessage('success', UI_TEXTS.registerSuccess);
          navigate(ROUTES.LOGIN);
        }} onNavigate={navigate} />;
      case ROUTES.EQUIPMENT_LIST:
        return <EquipmentListPage equipment={equipment} rentalRequests={rentalRequests} />;
      case ROUTES.STUDENT_REQUEST:
        if (userRole !== UserRole.Student) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <RentalRequestForm
                  availableEquipment={equipment.filter(e => e.status === EquipmentStatus.Available || e.status === EquipmentStatus.Rented)}
                  allEquipment={equipment}
                  rentalRequests={rentalRequests}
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
                    await db.addRequest(finalNewRequest);
                    setRentalRequests(prev => [...prev, finalNewRequest]);
                    showMessage('success', UI_TEXTS.requestSubmittedSuccessfully);
                    navigate(ROUTES.STUDENT_DASHBOARD);
                  }}
                  onShowMessage={showMessage}
                />;
      case ROUTES.STUDENT_DASHBOARD:
        if (userRole !== UserRole.Student) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
        return <StudentDashboard requests={rentalRequests.filter(r => r.studentId === (currentUser as RegisteredUser).studentId)} equipmentList={equipment} />;
      case ROUTES.ADMIN_DASHBOARD:
        if (userRole !== UserRole.Admin) { navigate(ROUTES.LOGIN); return <LoginPage onLogin={handleLogin} onNavigate={navigate} />; }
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
      default:
        return <HomePage onNavigate={navigate} currentUser={currentUser} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col pt-20 bg-gray-50"> {/* Added pt-20 for fixed header */}
      {renderHeader()}
      <main className="flex-grow container mx-auto p-4 md:p-6 lg:p-8">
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

const HomePage: React.FC<{onNavigate: (route: string) => void; currentUser: RegisteredUser | null}> = ({onNavigate, currentUser}) => {
  const userRole = currentUser?.role;
  return (
  <div className="text-center bg-white p-8 rounded-lg shadow-xl">
    <img src="/Base-told.png" alt="سامانه اجاره تجهیزات" className="mx-auto mb-6 max-w-full h-auto rounded-lg shadow-md" style={{ maxHeight: '300px' }} />
    <h2 className="text-3xl font-bold text-irib-blue mb-6">{UI_TEXTS.homeTitle}</h2>
    <p className="text-lg text-gray-700 mb-8 leading-relaxed">{UI_TEXTS.homeIntro}</p>
    <div className="space-y-4 md:space-y-0 md:space-x-4 md:space-x-reverse md:flex md:justify-center">
      <button onClick={() => onNavigate(ROUTES.EQUIPMENT_LIST)} className="btn-primary w-full md:w-auto text-lg px-8 py-3 rounded-lg shadow-md hover:shadow-lg transition-shadow duration-300 flex items-center justify-center">
        <ListIcon className="w-6 h-6 ml-2"/> مشاهده لیست تجهیزات
      </button>
      {userRole === UserRole.Student && (
        <button onClick={() => onNavigate(ROUTES.STUDENT_REQUEST)} className="bg-green-500 hover:bg-green-600 text-white w-full md:w-auto text-lg px-8 py-3 rounded-lg shadow-md hover:shadow-lg transition-shadow duration-300 flex items-center justify-center">
          <PlusCircleIcon className="w-6 h-6 ml-2"/> ثبت درخواست جدید
        </button>
      )}
       {!currentUser && (
         <button onClick={() => onNavigate(ROUTES.LOGIN)} className="bg-green-500 hover:bg-green-600 text-white w-full md:w-auto text-lg px-8 py-3 rounded-lg shadow-md hover:shadow-lg transition-shadow duration-300 flex items-center justify-center">
          <LoginIcon className="w-6 h-6 ml-2"/> ورود به سامانه
        </button>
       )}
    </div>
    <div className="mt-12 p-6 bg-gray-50 rounded-lg border border-gray-200">
        <h3 className="text-xl font-semibold text-irib-blue mb-3">{UI_TEXTS.homeStudentGuide}</h3>
        <ul className="list-disc list-inside text-gray-600 text-right space-y-2">
            <li>ابتدا از طریق دکمه "ورود به سامانه" با نقش دانشجویی وارد شوید.</li>
            <li>برای مشاهده تجهیزات موجود، به بخش "مشاهده لیست تجهیزات" مراجعه کنید.</li>
            <li>جهت ثبت درخواست، از گزینه "ثبت درخواست جدید" استفاده کرده و فرم مربوطه را تکمیل نمایید.</li>
            <li>وضعیت درخواست‌های خود را می‌توانید از "پنل دانشجو" پیگیری کنید.</li>
            <li>قبل از تحویل تجهیزات، دانلود و امضای "تعهدنامه" الزامی است.</li>
        </ul>
    </div>
  </div>
);
};

const LoginPage: React.FC<{ onLogin: (studentId: string, password: string) => boolean; onNavigate: (route: string) => void }> = ({ onLogin, onNavigate }) => {
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = () => {
    
    setError('');
    if (!studentId || !password) {
      setError('لطفاً شماره دانشجویی و رمز عبور را وارد کنید.');
      return;
    }
    const success = onLogin(studentId, password);
    if (!success) {
      setError(UI_TEXTS.loginFailed);
    }
  };

  return (
  <div className="max-w-md mx-auto mt-10 bg-white p-8 rounded-lg shadow-xl">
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
      <button type="button" onClick={handleSubmit} className="w-full btn-primary font-semibold py-3 px-4 rounded-lg shadow-md hover:shadow-lg transition-shadow duration-300 flex items-center justify-center text-lg">
        <LoginIcon className="w-6 h-6 ml-2" /> {UI_TEXTS.loginButton}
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

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = () => {
    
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
    onRegister(newUser);
  };

  return (
    <div className="max-w-lg mx-auto mt-10 bg-white p-8 rounded-lg shadow-xl">
      <h2 className="text-2xl font-bold text-irib-blue text-center mb-8">{UI_TEXTS.registerTitle}</h2>
      <p className="text-sm text-gray-600 text-center mb-6">{UI_TEXTS.registerPrompt}</p>
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputGroup label={UI_TEXTS.fullName} name="fullName" value={formData.fullName} onChange={handleChange} required placeholder="نام و نام خانوادگی" />
          <InputGroup label={UI_TEXTS.studentNumber} name="studentId" value={formData.studentId} onChange={handleChange} required placeholder="شماره دانشجویی" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <InputGroup label={UI_TEXTS.password} name="password" type="password" value={formData.password} onChange={handleChange} required placeholder="حداقل ۴ کاراکتر" />
          <InputGroup label="تکرار رمز عبور" name="confirmPassword" type="password" value={formData.confirmPassword} onChange={handleChange} required placeholder="تکرار رمز عبور" />
        </div>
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
        {error && <p className="text-red-500 text-sm text-center">{error}</p>}
        <button type="button" onClick={handleSubmit} className="w-full btn-primary font-semibold py-3 px-4 rounded-lg shadow-md hover:shadow-lg transition-shadow duration-300 text-lg">
          {UI_TEXTS.registerButton}
        </button>
        <div className="text-center mt-4">
          <p className="text-sm text-gray-600">{UI_TEXTS.alreadyHaveAccount}</p>
          <button type="button" onClick={() => onNavigate(ROUTES.LOGIN)} className="text-irib-blue hover:text-blue-700 font-semibold text-sm mt-1">
            {UI_TEXTS.loginButton}
          </button>
        </div>
      </div>
    </div>
  );
};

const EquipmentCard: React.FC<{ item: Equipment, isRentedToCurrentUser?: boolean }> = ({ item, isRentedToCurrentUser }) => {
  const getStatusColor = () => {
    switch (item.status) {
      case EquipmentStatus.Available: return 'bg-green-100 text-green-700 border-green-300';
      case EquipmentStatus.Rented: return 'bg-red-100 text-red-700 border-red-300';
      case EquipmentStatus.Maintenance: return 'bg-yellow-100 text-yellow-700 border-yellow-300';
      default: return 'bg-gray-100 text-gray-700 border-gray-300';
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-lg overflow-hidden transform hover:scale-105 transition-transform duration-300 flex flex-col">
      <img src={item.imageUrl || `https://via.placeholder.com/300x200?text=${encodeURIComponent(item.name)}`} alt={item.name} className="w-full h-48 object-cover"/>
      <div className="p-5 flex flex-col flex-grow">
        <h3 className="text-lg font-semibold text-irib-blue mb-2">{item.name}</h3>
        <p className="text-sm text-gray-600 mb-1"><span className="font-medium">{UI_TEXTS.equipmentType}:</span> {item.type}</p>
        <p className="text-sm text-gray-600 mb-1"><span className="font-medium">{UI_TEXTS.brand}:</span> {item.brand} - <span className="font-medium">{UI_TEXTS.model}:</span> {item.model}</p>
        <p className="text-sm text-gray-500 mb-3 flex-grow">{item.description.substring(0,100)}{item.description.length > 100 ? '...' : ''}</p>
        <div className="mt-auto pt-3">
          <span className={`px-3 py-1 text-xs font-semibold rounded-full ${getStatusColor()} border`}>
            {item.status}
            {isRentedToCurrentUser && item.status === EquipmentStatus.Rented && " (توسط شما)"}
          </span>
        </div>
    </div>
  </div>
);
};

const EquipmentListPage: React.FC<{ equipment: Equipment[], rentalRequests: RentalRequest[] }> = ({ equipment, rentalRequests }) => {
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
    <div className="bg-white p-6 rounded-lg shadow-xl">
      <h2 className="text-2xl font-bold text-irib-blue mb-6">{UI_TEXTS.equipmentListTitle}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredEquipment.map(item => (
            <EquipmentCard key={item.id} item={item} isRentedToCurrentUser={isEquipmentRentedByCurrentUser(item.id)} />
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
  onSubmit: (request: RentalRequest) => void;
  onShowMessage: (type: 'success' | 'error' | 'info', text: string) => void;
}> = ({ availableEquipment, allEquipment, rentalRequests, onSubmit, onShowMessage }) => {
  const initialFormData: RentalRequest = {
    id: '', studentName: '', studentId: '', department: '', contactNumber: '', email: '',
    projectTitle: '', requestedEquipment: [], proposedStartDate: '', proposedEndDate: '',
    commitmentLetterFile: null, commitmentLetterFileName: '', notesByStudent: '', status: RequestStatus.Pending, requestDate: '', history: []
  };
  const [formData, setFormData] = useState<RentalRequest>(initialFormData);
  const [selectedDateRange, setSelectedDateRange] = useState<AppDateRange>({ from: null, to: null });
  const [availableEquipmentForSelection, setAvailableEquipmentForSelection] = useState<Equipment[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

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

  const handleSubmit = () => {
    
    if (!formData.studentName || !formData.studentId || !formData.department || !formData.contactNumber || !formData.email || formData.requestedEquipment.length === 0 || !formData.proposedStartDate || !formData.proposedEndDate) {
      onShowMessage('error', UI_TEXTS.fillRequiredFields);
      return;
    }
    // Further validation (email format, phone format, date validity) can be added here
    onSubmit(formData);
    setFormData(initialFormData); // Reset form
    setSelectedDateRange({from: null, to: null});
  };
  
  const handleGenerateCommitment = () => {
    if (!formData.studentId || !formData.studentName || !formData.department || !formData.contactNumber || !formData.email || formData.requestedEquipment.length === 0 || !formData.proposedStartDate || !formData.proposedEndDate) {
      onShowMessage('error', UI_TEXTS.fillRequiredFields + " (اطلاعات دانشجو، تاریخ و تجهیزات انتخابی برای تولید تعهدنامه ضروری است)");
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

const StudentDashboard: React.FC<{ requests: RentalRequest[], equipmentList: Equipment[] }> = ({ requests, equipmentList }) => {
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
        <p className="text-gray-600">{UI_TEXTS.noRequestsFound}</p>
      </div>
    );
  }

  return (
    <div className="bg-white p-6 rounded-lg shadow-xl">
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
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRequestForModal, setSelectedRequestForModal] = useState<RentalRequest | null>(null);
  const [requestToUpdate, setRequestToUpdate] = useState<{id: string, newStatus: RequestStatus, notes: string, actualStart?: string, actualEnd?: string} | null>(null);

  const statusOptions = [UI_TEXTS.allStatuses, ...Object.values(RequestStatus)];

  const filteredRequests = useMemo(() => {
    return requests.filter(req => {
      const statusMatch = filterStatus === UI_TEXTS.allStatuses || req.status === filterStatus;
      const termMatch = searchTerm === '' ||
        req.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        req.studentId.includes(searchTerm) ||
        req.requestedEquipment.some(e => e.name.toLowerCase().includes(searchTerm.toLowerCase()));
      return statusMatch && termMatch;
    }).sort((a,b) => new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime());
  }, [requests, filterStatus, searchTerm]);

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
    
    setRequestToUpdate({
        id: reqId, 
        newStatus, 
        notes: req.notesByAdmin || '', 
        actualStart: defaultActualStart || (req.actualStartDate ? req.actualStartDate : undefined), // Keep existing if present
        actualEnd: defaultActualEnd || (req.actualEndDate ? req.actualEndDate : undefined) // Keep existing if present
    });
  };
  
  const confirmStatusUpdate = () => {
    if (requestToUpdate) {
        onUpdateRequestStatus(requestToUpdate.id, requestToUpdate.newStatus, requestToUpdate.notes, requestToUpdate.actualStart, requestToUpdate.actualEnd);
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
      </div>

      <div className="overflow-x-auto custom-scroll">
        <table className="min-w-full divide-y divide-gray-200 border border-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="th-cell">{UI_TEXTS.fullName}</th>
              <th className="th-cell">{UI_TEXTS.studentNumber}</th>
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
          onUpdateRequestStatus={(reqId, newStatus, notes, actualStart, actualEnd) => {
             // This prop is used by RequestDetailsModal to initiate an update,
             // which will then show the confirmation modal in AdminDashboard.
             setRequestToUpdate({id: reqId, newStatus, notes, actualStart, actualEnd});
          }}
        />
      )}
       {requestToUpdate && (
        <Modal isOpen={!!requestToUpdate} onClose={() => setRequestToUpdate(null)} title="تایید بروزرسانی وضعیت" size="md">
            <p className="mb-4">آیا از تغییر وضعیت این درخواست به "{requestToUpdate.newStatus}" مطمئن هستید؟</p>
            { (requestToUpdate.newStatus === RequestStatus.Delivered || requestToUpdate.newStatus === RequestStatus.Returned) &&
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
  onUpdateRequestStatus?: (requestId: string, newStatus: RequestStatus, notes?: string, actualStart?: string, actualEnd?: string) => void;
}> = ({ isOpen, onClose, request, equipmentList, userRole, onUpdateRequestStatus }) => {
  const [adminNotes, setAdminNotes] = useState(request.notesByAdmin || '');
  const [actualStartDate, setActualStartDate] = useState(request.actualStartDate ? request.actualStartDate.substring(0,10) : '');
  const [actualEndDate, setActualEndDate] = useState(request.actualEndDate ? request.actualEndDate.substring(0,10) : '');

  useEffect(() => {
    setAdminNotes(request.notesByAdmin || '');
    setActualStartDate(request.actualStartDate ? request.actualStartDate.substring(0,10) : '');
    setActualEndDate(request.actualEndDate ? request.actualEndDate.substring(0,10) : '');
  }, [request]);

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
    return null;
  }, [request.commitmentLetterFile]);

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
                 ) : request.commitmentLetterFileName ? ( // Fallback for filename only
                    <p className="text-gray-700">{UI_TEXTS.viewUploadedForm}: {request.commitmentLetterFileName} (فایل قابل پیش‌نمایش نیست)</p>
                 ) : null}
            </div>
        )}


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
  .react-modern-calendar-datepicker { direction: rtl; }
  .responsive-calendar .Calendar__monthYearContainer { display: flex; flex-direction: column-reverse; align-items: center;}
`;
document.head.appendChild(globalFormStyles);
