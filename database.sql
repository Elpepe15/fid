-- Future.id PostgreSQL schema (Neon / PostgreSQL)
-- Run this file once in your Neon SQL Editor.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 full_name text NOT NULL DEFAULT '',
 email text NOT NULL UNIQUE,
 nis text UNIQUE,
 role text NOT NULL DEFAULT 'student' CHECK(role IN ('student','counselor','admin')),
 password_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS career_assessments (
 id bigserial PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 answers jsonb NOT NULL DEFAULT '{}'::jsonb,
 result_code text,
 result_summary text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS career_plans (
 id bigserial PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 goal text NOT NULL,
 next_step text NOT NULL,
 target_date date,
 status text NOT NULL DEFAULT 'planned',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS consultation_requests (
 id bigserial PRIMARY KEY,
 student_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 counselor_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
 topic text NOT NULL,
 message text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','scheduled','completed','cancelled')),
 scheduled_at timestamptz,
 private_notes text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS career_resources (
 id bigserial PRIMARY KEY,
 title text NOT NULL,
 category text NOT NULL DEFAULT 'career',
 description text,
 content_url text,
 published boolean NOT NULL DEFAULT false,
 created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS career_fields (
 id bigserial PRIMARY KEY,
 title text NOT NULL,
 description text,
 skills text[] NOT NULL DEFAULT '{}',
 education_path text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_assessments_user_created ON career_assessments(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_plans_user_created ON career_plans(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consult_student_created ON consultation_requests(student_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consult_counselor_status ON consultation_requests(counselor_id,status);
CREATE INDEX IF NOT EXISTS idx_resources_published_created ON career_resources(published,created_at DESC);
