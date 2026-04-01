-- Mock data for WILP Nexus
-- Run AFTER schema: psql -d "doubt_clearing.db" -f sql/02_seed.sql

BEGIN;

-- Users
INSERT INTO users (email, name, avatar, job_title, industry, role)
VALUES
  ('admin@wilpnexus.local', 'WILP Admin', 'A', 'Admin', 'WILP Nexus', 'admin'),

  ('raj@bits-pilani.ac.in', 'Dr. Raj Kumar', 'R', 'Faculty', 'Education', 'faculty'),
  ('neha@bits-pilani.ac.in', 'Dr. Neha Singh', 'N', 'Faculty', 'Education', 'faculty'),
  ('arjun@bits-pilani.ac.in', 'Dr. Arjun Rao', 'A', 'Faculty', 'Education', 'faculty'),

  ('ananya@student.com', 'Ananya Rao', 'A', 'Student', 'Education', 'student'),
  ('sai@student.com', 'Sai Teja', 'S', 'Student', 'Education', 'student'),
  ('priya@student.com', 'Priya Sharma', 'P', 'Student', 'Education', 'student')
ON CONFLICT (email) DO NOTHING;

-- Subjects
INSERT INTO subjects (code, name)
VALUES
  ('DBMS', 'Database Management Systems'),
  ('OOP',  'Object Oriented Programming'),
  ('CN',   'Computer Networks'),
  ('DSA',  'Data Structures and Algorithms'),
  ('SE',   'Software Engineering')
ON CONFLICT (name) DO NOTHING;

-- Faculty teaches mapping
-- Raj: DBMS + SE
INSERT INTO faculty_subjects (faculty_email, subject_id)
SELECT 'raj@bits-pilani.ac.in', s.id FROM subjects s WHERE s.code IN ('DBMS','SE')
ON CONFLICT DO NOTHING;

-- Neha: OOP + DSA
INSERT INTO faculty_subjects (faculty_email, subject_id)
SELECT 'neha@bits-pilani.ac.in', s.id FROM subjects s WHERE s.code IN ('OOP','DSA')
ON CONFLICT DO NOTHING;

-- Arjun: CN
INSERT INTO faculty_subjects (faculty_email, subject_id)
SELECT 'arjun@bits-pilani.ac.in', s.id FROM subjects s WHERE s.code IN ('CN')
ON CONFLICT DO NOTHING;

-- Student enrollments (courses purchased)
-- Ananya: DBMS + OOP
INSERT INTO student_subjects (student_email, subject_id)
SELECT 'ananya@student.com', s.id FROM subjects s WHERE s.code IN ('DBMS','OOP')
ON CONFLICT DO NOTHING;

-- Sai: CN + DSA
INSERT INTO student_subjects (student_email, subject_id)
SELECT 'sai@student.com', s.id FROM subjects s WHERE s.code IN ('CN','DSA')
ON CONFLICT DO NOTHING;

-- Priya: SE
INSERT INTO student_subjects (student_email, subject_id)
SELECT 'priya@student.com', s.id FROM subjects s WHERE s.code IN ('SE')
ON CONFLICT DO NOTHING;

-- Doubts (students only, subject_id FK)
WITH subj AS (
  SELECT id, code, name FROM subjects
)
INSERT INTO doubts (title, description, subject_id, topic, category, status, author_email)
VALUES
  (
    'SCD Type 2 in PostgreSQL: best practice?',
    'I need a clean SCD2 approach with surrogate keys and effective dates. Can you share the recommended table design and merge logic?',
    (SELECT id FROM subj WHERE code='DBMS'),
    'SCD Type 2',
    'Concept',
    'unanswered',
    'ananya@student.com'
  ),
  (
    'Difference between abstraction and encapsulation',
    'In OOP, I get confused between abstraction and encapsulation. Can you explain with a small Java example?',
    (SELECT id FROM subj WHERE code='OOP'),
    'OOP Basics',
    'Concept',
    'unanswered',
    'ananya@student.com'
  ),
  (
    'What is the use of congestion control in TCP?',
    'Can you explain why congestion control is needed and how AIMD works at a high level?',
    (SELECT id FROM subj WHERE code='CN'),
    'TCP',
    'Exam',
    'unanswered',
    'sai@student.com'
  ),
  (
    'Time complexity for BFS vs DFS',
    'For a graph, what is the time and space complexity of BFS and DFS using adjacency list?',
    (SELECT id FROM subj WHERE code='DSA'),
    'Graph Traversal',
    'Assignment',
    'unanswered',
    'sai@student.com'
  ),
  (
    'What are functional and non-functional requirements?',
    'Please explain the difference and give real software examples for both.',
    (SELECT id FROM subj WHERE code='SE'),
    'Requirements',
    'Concept',
    'unanswered',
    'priya@student.com'
  );

-- Add a couple of responses
-- Raj answers DBMS doubt
WITH d AS (
  SELECT uuid FROM doubts
  WHERE author_email='ananya@student.com'
  ORDER BY created_at ASC
  LIMIT 1
)
INSERT INTO responses (doubt_uuid, content, responser_email, is_resolved)
SELECT
  d.uuid,
  'Use surrogate key + natural key + effective_start/effective_end + current_flag. On change: close current row (set end date) and insert a new row. Use unique constraint on (natural_key, current_flag) to enforce single current row.',
  'raj@bits-pilani.ac.in',
  false
FROM d;

-- Neha answers OOP doubt
WITH d AS (
  SELECT uuid FROM doubts
  WHERE topic='OOP Basics'
  LIMIT 1
)
INSERT INTO responses (doubt_uuid, content, responser_email, is_resolved)
SELECT
  d.uuid,
  'Encapsulation = bundling data + methods and restricting access via private fields/getters. Abstraction = exposing only essential behavior via interfaces/abstract classes. Example: interface List hides ArrayList internals.',
  'neha@bits-pilani.ac.in',
  true
FROM d;

-- Sync statuses for resolved responses
UPDATE doubts d
SET
  status = CASE
    WHEN x.any_resolved THEN 'resolved'
    WHEN x.cnt > 0 THEN 'answered'
    ELSE d.status
  END,
  response_count = x.cnt,
  updated_at = now()
FROM (
  SELECT doubt_uuid, COUNT(*)::int AS cnt, BOOL_OR(is_resolved) AS any_resolved
  FROM responses
  GROUP BY doubt_uuid
) x
WHERE d.uuid = x.doubt_uuid;

COMMIT;
