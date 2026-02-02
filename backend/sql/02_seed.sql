INSERT INTO users (email, name, avatar, job_title, industry, role)
VALUES
  ('sumanth@gmail.com', 'Sumanth Dadi', 'S', 'Data Analyst', 'Tech', 'professional'),
  ('ananya@student.com', 'Ananya Rao', 'A', 'Student', 'Education', 'student'),
  ('vikram@mentor.com', 'Vikram Shah', 'V', 'Mentor', 'Data/AI', 'mentor'),
  ('neha@community.com', 'Neha Singh', 'N', 'Moderator', 'Community', 'moderator');

INSERT INTO doubts (title, description, subject, topic, category, status, author_email, image_url)
VALUES
  ('How to model SCD Type 2 in Redshift?',
   'I need a clean SCD2 approach with surrogate keys and effective dates. What is the best practice?',
   'Data Warehousing',
   'SCD Type 2',
   'Concept',
   'open',
   'sumanth@gmail.com',
   NULL),
  ('Glue job failing with AccessDenied on S3',
   'My Glue job can read raw zone but fails writing curated zone. IAM role looks correct. What should I check?',
   'Data Engineering',
   'AWS Glue',
   'Assignment',
   'open',
   'ananya@student.com',
   NULL),
  ('Best way to design an Athena workgroup for governance?',
   'I want query limits, enforced output location, and tagging. What are key settings to apply?',
   'Analytics',
   'Athena',
   'Exam',
   'answered',
   'sumanth@gmail.com',
   NULL);

WITH d AS (
  SELECT uuid FROM doubts ORDER BY created_at ASC LIMIT 1
)
INSERT INTO responses (doubt_uuid, content, responser_email)
SELECT d.uuid,
       'Use surrogate key, natural key, effective_start, effective_end, and current_flag. Close old row and insert new row on change.',
       'vikram@mentor.com'
FROM d;

WITH d AS (
  SELECT uuid FROM doubts ORDER BY created_at ASC LIMIT 1
)
INSERT INTO responses (doubt_uuid, content, responser_email)
SELECT d.uuid,
       'Also consider using staging + transaction pattern in Redshift for clean SCD2 loads.',
       'sumanth@gmail.com'
FROM d;
