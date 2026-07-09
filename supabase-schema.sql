-- ============================================
-- سامانه اجاره تجهیزات دانشجویی
-- Database Schema for Supabase
-- ============================================

-- جدول کاربران
CREATE TABLE IF NOT EXISTS users (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  full_name TEXT NOT NULL,
  department TEXT DEFAULT '',
  contact_number TEXT DEFAULT '',
  email TEXT DEFAULT '',
  role TEXT DEFAULT 'student' CHECK (role IN ('admin', 'student')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- جدول تجهیزات
CREATE TABLE IF NOT EXISTS equipment (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  asset_number TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  type TEXT DEFAULT 'سایر',
  brand TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  status TEXT DEFAULT 'آزاد',
  history JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- جدول درخواست‌های اجاره
CREATE TABLE IF NOT EXISTS rental_requests (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  student_name TEXT NOT NULL,
  student_id TEXT NOT NULL,
  department TEXT DEFAULT '',
  contact_number TEXT DEFAULT '',
  email TEXT DEFAULT '',
  project_title TEXT DEFAULT '',
  requested_equipment JSONB DEFAULT '[]'::jsonb,
  proposed_start_date TEXT NOT NULL,
  proposed_end_date TEXT NOT NULL,
  actual_start_date TEXT,
  actual_end_date TEXT,
  commitment_letter_signed BOOLEAN DEFAULT false,
  notes_by_student TEXT DEFAULT '',
  notes_by_admin TEXT DEFAULT '',
  status TEXT DEFAULT 'در انتظار بررسی',
  request_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  history JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- جدول تنظیمات قالب PDF
CREATE TABLE IF NOT EXISTS template_config (
  id TEXT PRIMARY KEY DEFAULT 'default',
  config JSONB NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- درج کاربر مدیر پیش‌فرض
-- ============================================
INSERT INTO users (username, password, full_name, role, department, contact_number, email)
VALUES ('admin', '123456', 'ادمین سیستم', 'admin', 'تلویزیون', '09120000000', 'admin@irib.ac.ir')
ON CONFLICT (username) DO NOTHING;

-- ============================================
-- RLS (Row Level Security) Policies
-- ============================================

-- فعال‌سازی RLS
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_config ENABLE ROW LEVEL SECURITY;

-- سیاست دسترسی آزاد (برای MVP)
CREATE POLICY "Allow all access" ON users FOR ALL USING (true);
CREATE POLICY "Allow all access" ON equipment FOR ALL USING (true);
CREATE POLICY "Allow all access" ON rental_requests FOR ALL USING (true);
CREATE POLICY "Allow all access" ON template_config FOR ALL USING (true);
