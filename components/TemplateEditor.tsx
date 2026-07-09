import React, { useState, useEffect, useRef, useCallback } from 'react';
import { TemplateConfig, TextElement, loadTemplate, saveTemplate, resetTemplate } from '../services/templateService';
import { vazirmatnFontBase64, vazirmatnBoldBase64 } from '../services/fontData';
import { rooyaLogoBase64, tolidLogoBase64 } from '../services/logoData';

interface TemplateEditorProps {
  onShowMessage: (type: 'success' | 'error' | 'info', text: string) => void;
}

const PAGE_MM_W = 210;
const PAGE_MM_H = 297;
const BLUE = '#00529B';
const LIGHT_BG = '#f8f8f8';
const GRAY = '#787878';
const FONT_NAME = 'VazEditorFont';

const mm = (v: number, scale: number) => v * scale;

let fontInjected = false;
const injectFont = () => {
  if (fontInjected) return;
  fontInjected = true;
  const style = document.createElement('style');
  style.textContent = `
@font-face { font-family: '${FONT_NAME}'; src: url('data:font/ttf;base64,${vazirmatnFontBase64}') format('truetype'); font-weight: normal; font-style: normal; }
@font-face { font-family: '${FONT_NAME}'; src: url('data:font/ttf;base64,${vazirmatnBoldBase64}') format('truetype'); font-weight: bold; font-style: normal; }
`;
  document.head.appendChild(style);
};

const elY = (config: TemplateConfig, id: string, fallback: number) => {
  const e = config.elements.find(x => x.id === id);
  return e ? e.y : fallback;
};

const TemplateEditor: React.FC<TemplateEditorProps> = ({ onShowMessage }) => {
  const [config, setConfig] = useState<TemplateConfig>(() => { injectFont(); return loadTemplate(); });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1.8);
  const pageRef = useRef<HTMLDivElement>(null);
  const dragOff = useRef({ x: 0, y: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const ZOOMS = [1.2, 1.8, 2.5, 3.5, 5];

  useEffect(() => { saveTemplate(config); }, [config]);

  const upd = useCallback((id: string, p: Partial<TextElement>) => {
    setConfig(prev => ({
      ...prev,
      elements: prev.elements.map(e => e.id === id ? { ...e, ...p } : e),
    }));
  }, []);

  const sel = config.elements.find(e => e.id === selectedId) || null;

  const handleMouseDown = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setSelectedId(id);
    const el = config.elements.find(ee => ee.id === id);
    if (!el || !pageRef.current) return;
    const rect = pageRef.current.getBoundingClientRect();
    dragOff.current = {
      x: e.clientX - (rect.left + mm(el.x, zoom)),
      y: e.clientY - (rect.top + mm(el.y, zoom)),
    };
    setDragId(id);
  };

  useEffect(() => {
    if (!dragId) return;
    const move = (e: MouseEvent) => {
      const rect = pageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const el = config.elements.find(ee => ee.id === dragId);
      if (!el) return;
      const nx = (e.clientX - rect.left - dragOff.current.x) / zoom;
      const ny = (e.clientY - rect.top - dragOff.current.y) / zoom;
      if (el.type === 'line') {
        upd(dragId, { y: Math.max(0, Math.min(PAGE_MM_H, ny)) });
      } else {
        upd(dragId, {
          x: Math.max(0, Math.min(PAGE_MM_W, nx)),
          y: Math.max(0, Math.min(PAGE_MM_H, ny)),
        });
      }
    };
    const up = () => setDragId(null);
    addEventListener('mousemove', move);
    addEventListener('mouseup', up);
    return () => { removeEventListener('mousemove', move); removeEventListener('mouseup', up); };
  }, [dragId, config.elements, zoom, upd]);

  const cycleZoom = () => {
    setZoom(prev => { const i = ZOOMS.indexOf(prev); return ZOOMS[(i + 1) % ZOOMS.length]; });
  };

  const handleReset = () => { setConfig(resetTemplate()); setSelectedId(null); onShowMessage('success', 'به حالت اولیه بازگشت.'); };
  const handleDownload = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'template-config.json'; a.click();
    URL.revokeObjectURL(url);
    onShowMessage('success', 'فایل تنظیمات دانلود شد.');
  };
  const handleUpload = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target?.result as string) as TemplateConfig;
        if (imported.elements) { setConfig(imported); setSelectedId(null); onShowMessage('success', 'تنظیمات بارگذاری شد.'); }
        else onShowMessage('error', 'فرمت فایل نامعتبر.');
      } catch { onShowMessage('error', 'خطا در خواندن فایل.'); }
    };
    reader.readAsText(file);
  };

  const handleFontUpload = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file || !file.name.match(/\.(ttf|woff|woff2)$/i)) {
      onShowMessage('error', 'لطفاً فایل فونت با فرمت TTF, WOFF یا WOFF2 انتخاب کنید.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const b64 = (e.target?.result as string).split(',')[1] || '';
      const name = file.name.replace(/\.(ttf|woff|woff2)$/i, '');
      setConfig(prev => ({
        ...prev,
        fontFamily: name,
        uploadedFont: { name, data: b64 },
      }));
      const ext = file.name.match(/\.(ttf|woff|woff2)$/i)?.[1] || 'ttf';
      const fmt = ext === 'ttf' ? 'truetype' : ext === 'woff' ? 'woff' : 'woff2';
      const style = document.createElement('style');
      style.id = 'custom-font-style';
      style.textContent = `@font-face { font-family: '${name}'; src: url('data:font/${ext};base64,${b64}') format('${fmt}'); font-weight: normal; font-style: normal; }`;
      const old = document.getElementById('custom-font-style');
      if (old) old.remove();
      document.head.appendChild(style);
      onShowMessage('success', `فونت "${name}" بارگذاری شد.`);
    };
    reader.readAsDataURL(file);
  };

  const handleFontSelect = (font: string) => {
    setConfig(prev => ({ ...prev, fontFamily: font }));
  };

  const pwPx = mm(PAGE_MM_W, zoom);
  const phPx = mm(PAGE_MM_H, zoom);
  const mPx = mm(10, zoom);
  const cwPx = pwPx - 2 * mPx;
  const font = config.fontFamily === 'Vazirmatn' ? FONT_NAME : config.fontFamily;

  const inputClass = "w-full p-1.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500";

  const sectionInfoBoxY = elY(config, 'sectionInfoBox', 49.5);
  const sectionEquipmentY = elY(config, 'sectionEquipment', 87);
  const sectionCommitmentY = elY(config, 'sectionCommitment', 120);
  const sectionSignaturesY = elY(config, 'sectionSignatures', 253);

  const renderElement = (el: TextElement) => {
    const isSel = selectedId === el.id;
    const px = mm(el.x, zoom);
    const py = mm(el.y, zoom);

    if (el.type === 'line') {
      const w = mm(el.width || 150, zoom);
      const t = mm(el.thickness || 0.4, zoom);
      return (
        <div key={el.id}
             onMouseDown={e => handleMouseDown(e, el.id)}
             onClick={() => setSelectedId(el.id)}
             title={el.label}
             style={{
               position: 'absolute', left: px, top: py - t / 2,
               width: w, height: t, backgroundColor: el.color,
               cursor: 'ns-resize',
               zIndex: isSel || dragId === el.id ? 15 : 3,
               outline: isSel ? '2px solid #3b82f6' : 'none',
               outlineOffset: 2,
             }}>
          <div style={{ position: 'absolute', left: 0, top: -6, right: 0, bottom: -6, cursor: 'ns-resize' }} />
        </div>
      );
    }

    if (el.type === 'image') {
      const w = mm(el.width || 15, zoom);
      const h = mm(el.height || 15, zoom);
      const l = el.align === 'right' ? px - w : el.align === 'center' ? px - w / 2 : px;
      const b64 = el.id === 'logoRooya' ? rooyaLogoBase64 : el.id === 'logoTolid' ? tolidLogoBase64 : '';
      return (
        <div key={el.id}
             onMouseDown={e => handleMouseDown(e, el.id)}
             onClick={() => setSelectedId(el.id)}
             title={el.label}
             style={{
               position: 'absolute', left: l, top: py,
               width: w, height: h, cursor: 'move',
               border: isSel ? '2px solid #3b82f6' : '1px dashed #aaa',
               borderRadius: 2, overflow: 'hidden',
               zIndex: isSel || dragId === el.id ? 20 : 5,
               opacity: dragId === el.id ? 0.8 : 1,
               boxSizing: 'border-box',
             }}>
          {b64 ? (
            <img src={`data:image/png;base64,${b64}`} alt={el.label}
                 style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                 onError={e => { (e.target as HTMLElement).style.display = 'none'; }} />
          ) : (
            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#eee', fontSize: mm(2, zoom), color: '#999' }}>{el.label}</div>
          )}
          <span style={{ position: 'absolute', bottom: 1, left: 2, fontSize: mm(1.8, zoom), color: '#666', background: 'rgba(255,255,255,0.7)', padding: '0 2px', borderRadius: 1 }}>{el.label}</span>
        </div>
      );
    }

    const wPx = mm(el.width || 190, zoom);
    const l = el.align === 'right' ? px - wPx : el.align === 'center' ? px - wPx / 2 : px;
    return (
      <div key={el.id}
           onMouseDown={e => handleMouseDown(e, el.id)}
           onClick={() => setSelectedId(el.id)}
           title={el.label}
           style={{
             position: 'absolute', left: l, top: py, width: wPx,
             color: el.color, fontSize: mm(el.fontSize * 0.28, zoom),
             fontWeight: el.bold ? 'bold' : 'normal',
             textAlign: el.align, cursor: 'move', userSelect: 'none', direction: 'rtl',
             outline: isSel ? '2px solid #3b82f6' : 'none', outlineOffset: 1,
             backgroundColor: isSel ? 'rgba(59,130,246,0.06)' : 'transparent',
             zIndex: isSel || dragId === el.id ? 20 : 5, opacity: dragId === el.id ? 0.8 : 0.95,
             whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
             fontFamily: font,
           }}>
        {el.text.replace(/\$\{\w+\}/g, '***')}
      </div>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row gap-4" style={{ direction: 'rtl', fontFamily: font }}>
      {/* Page preview */}
      <div className="flex-shrink-0 bg-gray-100 p-3 rounded-lg overflow-auto" style={{ maxHeight: '85vh' }}>
        <div className="flex justify-between items-center mb-2" style={{ width: pwPx }}>
          <button onClick={cycleZoom}
                  className="bg-[#00529B] hover:bg-[#003d73] text-white text-xs px-3 py-1 rounded font-semibold transition-colors">
            {zoom}x بزرگ‌نمایی
          </button>
          <span className="text-xs text-gray-500">{Math.round(pwPx)}×{Math.round(phPx)} px</span>
        </div>

        <div className="overflow-hidden shadow-2xl" style={{ width: pwPx }}>
          <div ref={pageRef} className="relative bg-white" style={{ width: pwPx, height: phPx, overflow: 'hidden', direction: 'rtl', fontFamily: font }}>
            {/* Blue top bar */}
            <div style={{ position: 'absolute', left: mPx - 2, top: mPx - 2, width: cwPx + 4, height: 2, backgroundColor: BLUE, pointerEvents: 'none' }} />
            {/* Page border */}
            <div style={{ position: 'absolute', left: mPx - 2, top: mPx - 2, width: cwPx + 4, height: phPx - 2 * mPx + 4, border: '1px solid #ccc', pointerEvents: 'none' }} />

            {/* All editable elements (skip signature texts — rendered inside signature section) */}
            {config.elements.filter(e => e.id !== 'signature1' && e.id !== 'signature2' && e.id !== 'signature3').map(renderElement)}

            {/* Info box */}
            <div style={{ position: 'absolute', left: mPx, top: mm(sectionInfoBoxY, zoom), width: cwPx, height: mm(35, zoom), backgroundColor: LIGHT_BG, border: '1px solid #ccc', borderRadius: 2, pointerEvents: 'none', fontSize: mm(2.3, zoom), color: '#333', direction: 'rtl', fontFamily: font }}>
              <div style={{ padding: mm(2, zoom) }}>
                {[
                  ['نام و نام خانوادگی: علی رضایی', 'شماره دانشجویی: 98123456'],
                  ['رشته تحصیلی: مهندسی کامپیوتر', 'شماره تماس: 09121234567'],
                  ['ایمیل: ali@example.com', 'عنوان پروژه: پروژه پایانی'],
                  ['تاریخ درخواست: 1405/03/09', 'مدت زمان پیشنهادی: 1405/03/10 الی 1405/03/19'],
                ].map((row, ri) => (
                  <div key={ri} style={{ display: 'flex', marginTop: ri === 0 ? 0 : mm(1.5, zoom) }}>
                    <span style={{ width: '48%', fontWeight: 'bold' }}>{row[0]}</span>
                    <span style={{ width: '48%', fontWeight: 'bold' }}>{row[1]}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Equipment section header line */}
            <div style={{ position: 'absolute', left: mPx, top: mm(sectionEquipmentY - 2.5, zoom), width: cwPx, height: 0.5, backgroundColor: BLUE, pointerEvents: 'none' }} />

            {/* Equipment table */}
            <div style={{ position: 'absolute', left: mPx, top: mm(sectionEquipmentY + 7, zoom), width: cwPx, fontSize: mm(2, zoom), pointerEvents: 'none', direction: 'rtl', fontFamily: font }}>
              <div style={{ display: 'flex', backgroundColor: BLUE, color: 'white', fontWeight: 'bold' }}>
                {['ردیف', 'نام تجهیز', 'برند', 'مدل', 'شماره اموال'].map((h, i) => (
                  <div key={i} style={{ flex: i === 1 ? 2 : 1, textAlign: 'center', padding: mm(1, zoom), border: '1px solid #ccc', fontSize: mm(2, zoom) }}>{h}</div>
                ))}
              </div>
              {[
                ['۱', 'Rode NTG5 میکروفون', 'Rode', 'NTG5', 'IRIB-002'],
                ['۲', 'Aputure LS 600d Pro نور', 'Aputure', 'LS 600d Pro', 'IRIB-003'],
              ].map((row, i) => (
                <div key={i} style={{ display: 'flex', backgroundColor: i % 2 === 0 ? '#f5f8fc' : 'white' }}>
                  {row.map((cell, j) => (
                    <div key={j} style={{ flex: j === 1 ? 2 : 1, textAlign: j === 1 ? 'right' : 'center', padding: mm(0.6, zoom), border: '1px solid #ddd', fontSize: mm(2, zoom) }}>{cell}</div>
                  ))}
                </div>
              ))}
            </div>

            {/* Commitment section header line */}
            <div style={{ position: 'absolute', left: mPx, top: mm(sectionCommitmentY - 2.5, zoom), width: cwPx, height: 0.5, backgroundColor: BLUE, pointerEvents: 'none' }} />

            {/* Commitment box — full text, white-space pre-wrap, scrollable */}
            <div style={{ position: 'absolute', left: mPx, top: mm(sectionCommitmentY, zoom), width: cwPx, height: mm(sectionSignaturesY - sectionCommitmentY - 10, zoom), backgroundColor: LIGHT_BG, border: '1px solid #ccc', borderRadius: 2, pointerEvents: 'none', fontSize: mm(2, zoom), color: '#282828', lineHeight: 1.5, padding: mm(1.5, zoom), direction: 'rtl', textAlign: 'right', fontFamily: font, overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
              {config.commitmentText.replace(/\$\{\w+\}/g, '***')}
            </div>

            {/* Signatures — name at top */}
            {(() => {
              const sTop = mm(sectionSignaturesY, zoom);
              const third = cwPx / 3;
              const gap = mm(3, zoom);
              return (
                <div style={{ position: 'absolute', left: mPx, top: sTop, width: cwPx, height: mm(28, zoom), fontSize: mm(2.3, zoom), fontFamily: font }}>
                  <div style={{ position: 'absolute', left: third, top: 0, width: 1, height: mm(28, zoom), backgroundColor: '#d2d2d2', pointerEvents: 'none' }} />
                  <div style={{ position: 'absolute', left: 2 * third, top: 0, width: 1, height: mm(28, zoom), backgroundColor: '#d2d2d2', pointerEvents: 'none' }} />
                  {['signature1', 'signature2', 'signature3'].map((id, i) => {
                    const sigEl = config.elements.find(e => e.id === id);
                    const colW = third - gap;
                    const rightX = cwPx - gap - 1 - i * (third - 1);
                    const nameText = i === 0 ? 'علی رضایی' : '';
                    return (
                      <div key={id} style={{ position: 'absolute', right: cwPx - rightX, top: 0, width: colW, userSelect: 'none' }}>
                        {/* Name at top */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', fontSize: mm(2.1, zoom), pointerEvents: 'none' }}>
                          <span style={{ color: '#333', fontWeight: 'bold' }}>نام:</span>
                          <span style={{ marginRight: mm(1, zoom), flex: 1, textAlign: 'right', borderBottom: '1px dashed #b0b0b0', color: '#333' }}>{nameText || ''}</span>
                        </div>
                        {/* Signature title — clickable */}
                        <div onClick={() => { setSelectedId(id); }}
                             onMouseDown={e => e.stopPropagation()}
                             style={{ textAlign: 'right', color: BLUE, fontWeight: 'bold', fontSize: mm(2.3, zoom), marginTop: mm(1.5, zoom), cursor: 'pointer', outline: selectedId === id ? '2px solid #3b82f6' : 'none', outlineOffset: 1 }}>
                          {sigEl?.text || id}
                        </div>
                        {/* Signature line */}
                        <div style={{ marginTop: mm(2, zoom), borderTop: '1px solid #666', pointerEvents: 'none' }} />
                        {/* Date */}
                        <div style={{ marginTop: mm(1.5, zoom), fontSize: mm(2.1, zoom), color: '#333', textAlign: 'right', fontWeight: 'bold', pointerEvents: 'none' }}>تاریخ: 1405/03/09</div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Properties panel */}
      <div className="flex-1 bg-white p-4 rounded-lg shadow-lg overflow-y-auto" style={{ maxHeight: '85vh', fontFamily: font }}>
        <h2 className="text-lg font-bold text-[#00529B] mb-4" style={{ fontFamily: font }}>ویرایشگر گرافیکی قالب تعهدنامه</h2>

        {/* Font selector */}
        <div className="bg-gray-50 p-3 rounded-lg border mb-4">
          <label className="text-xs font-semibold text-gray-700 block mb-1">فونت قالب</label>
          <div className="flex gap-2">
            <select className={inputClass} value={config.fontFamily}
                    onChange={e => handleFontSelect(e.target.value)}>
              <option value="Vazirmatn">وزیرمتن (Vazirmatn)</option>
              {config.uploadedFont && <option value={config.uploadedFont.name}>{config.uploadedFont.name}</option>}
            </select>
            <button onClick={() => fileInputRef.current?.click()}
                    className="bg-gray-600 hover:bg-gray-700 text-white px-3 py-1 rounded text-xs font-semibold transition-colors shrink-0">
              آپلود فونت
            </button>
          </div>
          <input type="file" accept=".ttf,.woff,.woff2" className="hidden" ref={fileInputRef} onChange={handleFontUpload} />
        </div>

        {!sel && (
          <div className="text-sm text-gray-500 bg-gray-50 p-4 rounded-lg leading-relaxed">
            روی هر متن، تصویر یا خط در صفحه کلیک کنید تا ویرایش شود.
            المان‌های خطی (خطوط جداکننده و موقعیت بخش‌ها) را با ماوس بالا/پایین ببرید.
            المان‌های متنی و تصویری را آزادانه جابجا کنید.
            برای بزرگ‌نمایی از دکمه بالا استفاده کنید.
          </div>
        )}

        {sel && (
          <div className="space-y-3 mb-4">
            <h3 className="font-semibold text-sm text-gray-700 border-b pb-1">
              {sel.label}
              {sel.type === 'image' ? ' (تصویر)' : sel.type === 'line' ? ' (خط)' : ' (متن)'}
            </h3>

            {sel.type === 'text' && (
              <div>
                <label className="text-xs text-gray-600 block mb-0.5">متن</label>
                <input className={inputClass} value={sel.text}
                       onChange={e => upd(sel.id, { text: e.target.value })} />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {sel.type !== 'line' && (
                <div>
                  <label className="text-xs text-gray-600 block mb-0.5">X (mm)</label>
                  <input type="number" step={0.5} className={inputClass}
                         value={Math.round(sel.x * 10) / 10}
                         onChange={e => upd(sel.id, { x: parseFloat(e.target.value) || 0 })} />
                </div>
              )}
              <div>
                <label className="text-xs text-gray-600 block mb-0.5">Y (mm)</label>
                <input type="number" step={0.5} className={inputClass}
                       value={Math.round(sel.y * 10) / 10}
                       onChange={e => upd(sel.id, { y: parseFloat(e.target.value) || 0 })} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-gray-600 block mb-0.5">عرض (mm)</label>
                <input type="number" min={5} max={200} step={1} className={inputClass}
                       value={sel.width || (sel.type === 'line' ? 150 : 15)}
                       onChange={e => upd(sel.id, { width: parseFloat(e.target.value) || 1 })} />
              </div>
              {sel.type === 'image' && (
                <div>
                  <label className="text-xs text-gray-600 block mb-0.5">ارتفاع (mm)</label>
                  <input type="number" min={5} max={50} step={1} className={inputClass}
                         value={sel.height || 15}
                         onChange={e => upd(sel.id, { height: parseFloat(e.target.value) || 15 })} />
                </div>
              )}
              {sel.type === 'line' && (
                <div>
                  <label className="text-xs text-gray-600 block mb-0.5">ضخامت (mm)</label>
                  <input type="number" min={0.1} max={5} step={0.1} className={inputClass}
                         value={sel.thickness || 0.4}
                         onChange={e => upd(sel.id, { thickness: parseFloat(e.target.value) || 0.4 })} />
                </div>
              )}
            </div>

            {sel.type === 'text' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-gray-600 block mb-0.5">سایز فونت</label>
                  <input type="number" min={4} max={30} step={0.5} className={inputClass}
                         value={sel.fontSize}
                         onChange={e => upd(sel.id, { fontSize: parseFloat(e.target.value) || 8 })} />
                </div>
                <div>
                  <label className="text-xs text-gray-600 block mb-0.5">تراز</label>
                  <select className={inputClass} value={sel.align}
                          onChange={e => upd(sel.id, { align: e.target.value as 'right' | 'left' | 'center' })}>
                    <option value="right">راست</option>
                    <option value="center">وسط</option>
                    <option value="left">چپ</option>
                  </select>
                </div>
              </div>
            )}

            {(sel.type === 'line' || sel.type === 'image') && (
              <div>
                <label className="text-xs text-gray-600 block mb-0.5">رنگ</label>
                <input type="color" className="w-full h-8 rounded border cursor-pointer" value={sel.color}
                       onChange={e => upd(sel.id, { color: e.target.value })} />
              </div>
            )}

            {sel.type === 'text' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-gray-600 block mb-0.5">رنگ</label>
                  <input type="color" className="w-full h-8 rounded border cursor-pointer" value={sel.color}
                         onChange={e => upd(sel.id, { color: e.target.value })} />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                    <input type="checkbox" checked={sel.bold}
                           onChange={e => upd(sel.id, { bold: e.target.checked })} />
                    ضخیم (Bold)
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mt-4 pt-4 border-t">
          <label className="text-xs font-semibold text-gray-700 block mb-1">متن تعهدنامه</label>
          <textarea className="w-full p-2 border border-gray-300 rounded text-xs leading-relaxed font-mono"
                    rows={10} value={config.commitmentText}
                    onChange={e => setConfig(prev => ({ ...prev, commitmentText: e.target.value }))}
                    style={{ whiteSpace: 'pre-wrap', fontFamily: font }} />
          <div className="p-2 bg-blue-50 rounded border border-blue-200 mt-2 text-xs text-gray-600">
            متغیرها: <code className="bg-white px-0.5 rounded">{'${studentName}'}</code> <code className="bg-white px-0.5 rounded">{'${studentId}'}</code> <code className="bg-white px-0.5 rounded">{'${department}'}</code>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          <button onClick={() => { saveTemplate(config); onShowMessage('success', 'ذخیره شد.'); }}
                  className="bg-[#00529B] hover:bg-[#003d73] text-white px-4 py-1.5 rounded text-sm font-semibold transition-colors">
            ذخیره
          </button>
          <button onClick={handleReset}
                  className="bg-red-500 hover:bg-red-600 text-white px-4 py-1.5 rounded text-sm font-semibold transition-colors">
            بازنشانی
          </button>
          <button onClick={handleDownload}
                  className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-1.5 rounded text-sm font-semibold transition-colors">
            دانلود
          </button>
          <label className="bg-gray-500 hover:bg-gray-600 text-white px-4 py-1.5 rounded text-sm font-semibold transition-colors cursor-pointer">
            آپلود
            <input type="file" accept=".json" className="hidden" onChange={handleUpload} />
          </label>
        </div>
      </div>
    </div>
  );
};

export default TemplateEditor;
