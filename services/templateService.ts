const STORAGE_KEY = 'commitment-template-config';

export interface TextElement {
  id: string;
  type: 'text' | 'image' | 'line';
  label: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  align: 'right' | 'left' | 'center';
  bold: boolean;
  color: string;
  width?: number;
  height?: number;
  thickness?: number;
}

export interface UploadedFont {
  name: string;
  data: string;
}

export interface TemplateConfig {
  elements: TextElement[];
  pageWidth: number;
  pageHeight: number;
  margin: number;
  commitmentText: string;
  fontFamily: string;
  uploadedFont?: UploadedFont;
}

const defaultElements: TextElement[] = [
  { id: 'logoRooya', type: 'image', label: 'لوگوی رویا', text: '', x: 12, y: 15, fontSize: 8, align: 'left', bold: false, color: '#000000', width: 15, height: 15 },
  { id: 'logoTolid', type: 'image', label: 'لوگوی تولید', text: '', x: 183, y: 15, fontSize: 8, align: 'right', bold: false, color: '#000000', width: 15, height: 15 },
  { id: 'orgName', type: 'text', label: 'نام سازمان', text: 'دانشگاه صدا و سیما – بخش تولید دانشجویی', x: 105, y: 17, fontSize: 16, align: 'center', bold: true, color: '#00529B' },
  { id: 'subtitle', type: 'text', label: 'زیرعنوان', text: 'سامانه جامع مدیریت اجاره تجهیزات دانشجویی', x: 105, y: 23, fontSize: 8, align: 'center', bold: false, color: '#787878' },
  { id: 'title', type: 'text', label: 'عنوان اصلی', text: 'تعهدنامه تحویل و استفاده از تجهیزات', x: 105, y: 33, fontSize: 13, align: 'center', bold: true, color: '#000000' },
  { id: 'refDate', type: 'text', label: 'شماره و تاریخ', text: 'شماره: ${studentId} - تاریخ: ${todayStr}', x: 105, y: 39.5, fontSize: 7.5, align: 'center', bold: false, color: '#787878' },
  { id: 'studentInfoTitle', type: 'text', label: 'عنوان اطلاعات دانشجو', text: 'اطلاعات دانشجو', x: 200, y: 49.5, fontSize: 10, align: 'right', bold: true, color: '#00529B' },
  { id: 'equipmentTitle', type: 'text', label: 'عنوان تجهیزات', text: 'تجهیزات درخواستی', x: 200, y: 87, fontSize: 10, align: 'right', bold: true, color: '#00529B' },
  { id: 'commitmentTitle', type: 'text', label: 'عنوان متن تعهد', text: 'متن تعهدنامه', x: 200, y: 120, fontSize: 10, align: 'right', bold: true, color: '#00529B' },
  { id: 'signature1', type: 'text', label: 'امضاء دانشجو', text: 'امضاء دانشجو', x: 197, y: 253, fontSize: 8, align: 'right', bold: true, color: '#00529B' },
  { id: 'signature2', type: 'text', label: 'امضاء استاد راهنما', text: 'امضاء استاد راهنما', x: 135, y: 253, fontSize: 8, align: 'right', bold: true, color: '#00529B' },
  { id: 'signature3', type: 'text', label: 'امضاء مسئول تحویل', text: 'امضاء مسئول تحویل‌دهنده', x: 73, y: 253, fontSize: 8, align: 'right', bold: true, color: '#00529B' },
  { id: 'footer', type: 'text', label: 'متن فوتر', text: 'فرم تعهدنامه ${appName} - نسخه ${todayStr}', x: 105, y: 291.5, fontSize: 6.5, align: 'center', bold: false, color: '#787878' },
  { id: 'headerDivider', type: 'line', label: 'خط جداکننده بالا', text: '', x: 30, y: 29, width: 150, color: '#00529B', thickness: 0.4, fontSize: 0, bold: false, align: 'left' },
  { id: 'sectionInfoBox', type: 'line', label: 'موقعیت جعبه اطلاعات', text: '', x: 10, y: 49.5, width: 190, color: '#00529B', thickness: 0.2, fontSize: 0, bold: false, align: 'left' },
  { id: 'sectionEquipment', type: 'line', label: 'موقعیت جدول تجهیزات', text: '', x: 10, y: 87, width: 190, color: '#00529B', thickness: 0.2, fontSize: 0, bold: false, align: 'left' },
  { id: 'sectionCommitment', type: 'line', label: 'موقعیت جعبه تعهد', text: '', x: 10, y: 120, width: 190, color: '#00529B', thickness: 0.2, fontSize: 0, bold: false, align: 'left' },
  { id: 'sectionSignatures', type: 'line', label: 'موقعیت امضاءها', text: '', x: 10, y: 253, width: 190, color: '#00529B', thickness: 0.2, fontSize: 0, bold: false, align: 'left' },
  { id: 'footerDivider', type: 'line', label: 'خط جداکننده پایین', text: '', x: 25, y: 288, width: 160, color: '#00529B', thickness: 0.3, fontSize: 0, bold: false, align: 'left' },
];

export const defaultTemplate: TemplateConfig = {
  elements: defaultElements,
  pageWidth: 210,
  pageHeight: 297,
  margin: 10,
  fontFamily: 'Vazirmatn',
  commitmentText: `اینجانب ${'${studentName}'}، دانشجوی رشته ${'${department}'} به شماره دانشجویی ${'${studentId}'}، بدینوسیله تعهد می‌نمایم که تجهیزات ذکر شده در جدول فوق را به صورت امانت از دانشگاه صدا و سیما تحویل گرفته‌ام.

تعهدات اینجانب به شرح زیر است :
(۱)مسئولیت کامل حفظ و نگهداری صحیح از تجهیزات و بازگرداندن آن‌ها در تاریخ مقرر و در همان وضعیت اولیه برعهده اینجانب می‌باشد

(۲) در صورت بروز هرگونه خسارت ، خرابی ، مفقودی یا سرقت تجهیزات ، مسئولیت جبران آن طبق مقررات دانشگاه بر عهده من خواهد بود 

(۳)متعهد می‌شوم از تجهیزات صرفاً برای اهداف آموزشی و پروژه دانشجویی خود استفاده نمایم و از در اختیار قرار دادن آن به دیگران ]حق واگذاری ، فروش ، رهن یا اجاره[خودداری کنم

(۵)متعهد می‌شوم در پایان مدت مقرر ، تجهیزات را به واحد اموال دانشگاه تحویل دهم. در صورت تأخیر ، مسئولیت عواقب آن بر عهده اینجانب می‌باشد

در صورت تخلف از هر یک از بندهای فوق ، دانشگاه مجاز به اعمال اقدامات قانونی و انضباطی علیه اینجانب خواهد بود .`,
};

export const loadTemplate = (): TemplateConfig => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      // Migrate old flat-field config to new elements array
      if (!parsed.elements) return JSON.parse(JSON.stringify(defaultTemplate));
      return parsed;
    }
  } catch {}
  return JSON.parse(JSON.stringify(defaultTemplate));
};

export const saveTemplate = (config: TemplateConfig): void => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
};

export const resetTemplate = (): TemplateConfig => {
  localStorage.removeItem(STORAGE_KEY);
  return JSON.parse(JSON.stringify(defaultTemplate));
};

export const renderText = (text: string, vars: Record<string, string>): string => {
  return text.replace(/\$\{(\w+)\}/g, (_, key) => vars[key] || '');
};
