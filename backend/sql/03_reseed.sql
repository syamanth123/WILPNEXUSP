-- ═══════════════════════════════════════════════════════════
-- WILP NEXUS – Full Database Reset & Reseed
-- Only Mathematics and Communications subjects
-- Run: psql -d your_db -f 03_reseed.sql
-- ═══════════════════════════════════════════════════════════

-- Drop existing data (order matters for FK constraints)
TRUNCATE response_feedback CASCADE;
TRUNCATE feedback CASCADE;
TRUNCATE notifications CASCADE;
TRUNCATE responses CASCADE;
TRUNCATE doubts CASCADE;
TRUNCATE faculty_subjects CASCADE;
TRUNCATE student_subjects CASCADE;
TRUNCATE subjects CASCADE;
TRUNCATE users CASCADE;

-- Create faculty_activities table if not exists
CREATE TABLE IF NOT EXISTS faculty_activities (
  id SERIAL PRIMARY KEY,
  faculty_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  doubt_title TEXT NOT NULL,
  doubt_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_faculty_activities_faculty_id ON faculty_activities(faculty_id);

TRUNCATE faculty_activities CASCADE;

-- ═══════════════════════════ USERS ═══════════════════════════

INSERT INTO users (email, name, avatar, job_title, industry, role) VALUES
  ('admin@wilpnexus.local', 'WILP Admin', 'A', 'Platform Administrator', 'WILP Nexus', 'admin'),
  ('raj@bits-pilani.ac.in', 'Dr. Raj Kumar', 'R', 'Associate Professor', 'Education', 'faculty'),
  ('neha@bits-pilani.ac.in', 'Dr. Neha Singh', 'N', 'Assistant Professor', 'Education', 'faculty'),
  ('arjun@bits-pilani.ac.in', 'Dr. Arjun Rao', 'A', 'Professor', 'Education', 'faculty'),
  ('ananya@student.com', 'Ananya Rao', 'A', 'Software Developer', 'IT Services', 'student'),
  ('sai@student.com', 'Sai Teja', 'S', 'Data Analyst', 'Finance', 'student'),
  ('priya@student.com', 'Priya Sharma', 'P', 'QA Engineer', 'Healthcare IT', 'student'),
  ('meera@student.com', 'Meera Iyer', 'M', 'UX Designer', 'EdTech', 'student'),
  ('vikram@student.com', 'Vikram Patil', 'V', 'Network Engineer', 'Telecom', 'student');

-- ═══════════════════════════ SUBJECTS ═══════════════════════════

INSERT INTO subjects (code, name, is_active) VALUES
  ('MATH', 'Mathematics', TRUE),
  ('COMM', 'Communications', TRUE);

-- ═══════════════════════════ FACULTY ↔ SUBJECT ═══════════════════════════

INSERT INTO faculty_subjects (faculty_email, subject_id)
SELECT 'raj@bits-pilani.ac.in', id FROM subjects WHERE code = 'MATH';

INSERT INTO faculty_subjects (faculty_email, subject_id)
SELECT 'neha@bits-pilani.ac.in', id FROM subjects WHERE code = 'COMM';

INSERT INTO faculty_subjects (faculty_email, subject_id)
SELECT 'arjun@bits-pilani.ac.in', id FROM subjects WHERE code = 'MATH';

INSERT INTO faculty_subjects (faculty_email, subject_id)
SELECT 'arjun@bits-pilani.ac.in', id FROM subjects WHERE code = 'COMM';

-- ═══════════════════════════ STUDENT ↔ SUBJECT ═══════════════════════════

-- All students enrolled in both subjects
INSERT INTO student_subjects (student_email, subject_id)
SELECT s.email, sub.id
FROM (VALUES ('ananya@student.com'), ('sai@student.com'), ('priya@student.com'), ('meera@student.com'), ('vikram@student.com')) AS s(email)
CROSS JOIN subjects sub;

-- ═══════════════════════════ DOUBTS ═══════════════════════════

INSERT INTO doubts (title, description, subject_id, topic, category, author_email, status) VALUES
(
  'Understanding Quadratic Equations',
  'I am having trouble understanding how to solve quadratic equations using the quadratic formula. Can someone explain the steps clearly with examples?',
  (SELECT id FROM subjects WHERE code = 'MATH'),
  'Algebra',
  'Concept',
  'ananya@student.com',
  'answered'
),
(
  'Effective business communication strategies',
  'What are the key strategies for effective business communication in a corporate environment? How do written vs verbal communication differ in professional settings?',
  (SELECT id FROM subjects WHERE code = 'COMM'),
  'Business Communication',
  'Concept',
  'ananya@student.com',
  'resolved'
),
(
  'Integration by Parts – step by step',
  'Can someone walk me through integration by parts with a complex example? I understand the formula but struggle with choosing u and dv correctly.',
  (SELECT id FROM subjects WHERE code = 'MATH'),
  'Calculus',
  'Exam',
  'sai@student.com',
  'answered'
),
(
  'Shannon''s Communication Model explained',
  'Can you explain Shannon''s communication model and its components? How does noise affect the message transmission and what are modern applications of this model?',
  (SELECT id FROM subjects WHERE code = 'COMM'),
  'Communication Models',
  'Assignment',
  'sai@student.com',
  'answered'
),
(
  'Eigenvalues and Eigenvectors – practical use?',
  'I understand the math behind eigenvalues/eigenvectors but I cannot visualize their practical applications. Can someone explain with real-world examples from engineering or data science?',
  (SELECT id FROM subjects WHERE code = 'MATH'),
  'Linear Algebra',
  'Concept',
  'priya@student.com',
  'resolved'
),
(
  'How to write an effective technical report?',
  'What are the key sections and best practices for writing a technical report? How should we structure the abstract, methodology, and conclusion for maximum clarity?',
  (SELECT id FROM subjects WHERE code = 'COMM'),
  'Technical Writing',
  'Concept',
  'priya@student.com',
  'answered'
),
(
  'Probability distributions – Normal vs Poisson',
  'When should I use Normal distribution vs Poisson distribution? I keep confusing the conditions for each. A comparison with examples would help.',
  (SELECT id FROM subjects WHERE code = 'MATH'),
  'Probability',
  'Concept',
  'meera@student.com',
  'answered'
),
(
  'Cross-cultural communication challenges',
  'What are the main challenges in cross-cultural communication in multinational teams? How can we overcome language barriers and cultural misunderstandings?',
  (SELECT id FROM subjects WHERE code = 'COMM'),
  'Intercultural Communication',
  'Exam',
  'meera@student.com',
  'answered'
),
(
  'Differential equations – first order methods',
  'Can someone explain the different methods for solving first-order differential equations (separable, exact, integrating factor)? When do we use which method?',
  (SELECT id FROM subjects WHERE code = 'MATH'),
  'Differential Equations',
  'Assignment',
  'vikram@student.com',
  'resolved'
),
(
  'Presentation skills for working professionals',
  'How can working professionals improve their presentation skills? What are key techniques for engaging an audience during technical presentations?',
  (SELECT id FROM subjects WHERE code = 'COMM'),
  'Presentation Skills',
  'Concept',
  'vikram@student.com',
  'answered'
),
(
  'Is Fourier Transform needed for our exam?',
  'The syllabus mentions Fourier transform but the professor only briefly covered it. Will it be in the exam? Can someone explain the intuition behind it?',
  (SELECT id FROM subjects WHERE code = 'MATH'),
  'Transforms',
  'Exam',
  'ananya@student.com',
  'unanswered'
);

-- Update the anonymous doubt
UPDATE doubts SET is_anonymous = TRUE, anonymous_label = 'Working Professional'
WHERE title = 'Is Fourier Transform needed for our exam?';

-- ═══════════════════════════ RESPONSES ═══════════════════════════

-- Doubt 1: Quadratic Equations
INSERT INTO responses (doubt_uuid, content, responser_email, is_faculty_verified)
SELECT uuid, 'Great question! The quadratic formula is x = (-b ± √(b²-4ac)) / 2a.

Steps:
1. Write equation in standard form: ax² + bx + c = 0
2. Identify a, b, c values
3. Calculate discriminant D = b² - 4ac
4. If D > 0: two real roots; D = 0: one root; D < 0: complex roots
5. Substitute into formula and simplify

Example: 2x² + 5x - 3 = 0 → a=2, b=5, c=-3 → D=25+24=49 → x = (-5±7)/4 → x=0.5 or x=-3', 'raj@bits-pilani.ac.in', TRUE
FROM doubts WHERE title = 'Understanding Quadratic Equations';

-- Doubt 2: Business Communication (resolved)
INSERT INTO responses (doubt_uuid, content, responser_email, is_faculty_verified, is_resolved)
SELECT uuid, 'Key business communication strategies:

1. **Clarity & Conciseness**: Be direct, avoid jargon when possible
2. **Active Listening**: Paraphrase and confirm understanding
3. **Written vs Verbal**: Written = permanent record, formal; Verbal = immediate feedback, nuanced
4. **Email Etiquette**: Clear subject line, structured body, professional tone
5. **Feedback Loop**: Always confirm receipt and understanding

Remember: 7-38-55 rule (Mehrabian) – words account for 7%, tone 38%, body language 55% in face-to-face communication.', 'neha@bits-pilani.ac.in', TRUE, TRUE
FROM doubts WHERE title = 'Effective business communication strategies';

-- Doubt 2: Peer response
INSERT INTO responses (doubt_uuid, content, responser_email, likes, helpful_count)
SELECT uuid, 'Adding to Dr. Neha''s answer – in my experience at work, using the STAR method (Situation, Task, Action, Result) helps structure business communications, especially in emails and reports.', 'meera@student.com', 3, 2
FROM doubts WHERE title = 'Effective business communication strategies';

-- Doubt 3: Integration by Parts
INSERT INTO responses (doubt_uuid, content, responser_email, is_faculty_verified)
SELECT uuid, 'Integration by Parts formula: ∫u dv = uv - ∫v du

Use LIATE rule to choose u:
L = Logarithmic
I = Inverse trig
A = Algebraic
T = Trigonometric
E = Exponential

Example: ∫x·eˣ dx
- Choose u = x (algebraic), dv = eˣ dx
- Then du = dx, v = eˣ
- Result: x·eˣ - ∫eˣ dx = x·eˣ - eˣ + C = eˣ(x-1) + C

Key tip: If your integral gets more complex after applying the formula, you likely chose u and dv in the wrong order.', 'raj@bits-pilani.ac.in', TRUE
FROM doubts WHERE title = 'Integration by Parts – step by step';

-- Doubt 4: Shannon's Model - peer
INSERT INTO responses (doubt_uuid, content, responser_email, likes, helpful_count)
SELECT uuid, 'Shannon''s Communication Model has 5 components:
1. Sender (information source)
2. Encoder (transmitter)
3. Channel (medium)
4. Decoder (receiver)
5. Destination

Noise affects at the channel level. Modern applications include digital communications, internet protocols, and even social media messaging.', 'sai@student.com', 5, 4
FROM doubts WHERE title LIKE 'Shannon%';

-- Doubt 4: Faculty verification
INSERT INTO responses (doubt_uuid, content, responser_email, is_faculty_verified)
SELECT uuid, 'Sai''s answer is correct! I''d add that Shannon also introduced the concept of channel capacity (C = B·log₂(1 + S/N)), which tells us the maximum rate of error-free data transmission. This is fundamental to understanding bandwidth limitations.', 'neha@bits-pilani.ac.in', TRUE
FROM doubts WHERE title LIKE 'Shannon%';

-- Doubt 5: Eigenvalues (resolved)
INSERT INTO responses (doubt_uuid, content, responser_email, is_faculty_verified, is_resolved)
SELECT uuid, 'Eigenvalues/eigenvectors have many practical applications:

1. **PCA (Data Science)**: Principal Component Analysis uses eigenvectors to find directions of maximum variance
2. **Google PageRank**: The ranking algorithm uses eigenvectors of the web link matrix
3. **Vibration Analysis**: Eigenvalues represent natural frequencies of structures
4. **Quantum Mechanics**: Observable measurements correspond to eigenvalues

Think of eigenvectors as directions that don''t change under transformation – they only get scaled by the eigenvalue.', 'raj@bits-pilani.ac.in', TRUE, TRUE
FROM doubts WHERE title LIKE 'Eigenvalues%';

-- Doubt 6: Technical Report Writing
INSERT INTO responses (doubt_uuid, content, responser_email, is_faculty_verified)
SELECT uuid, 'A technical report should include:

1. **Title Page**: Clear, descriptive title
2. **Abstract**: 150-300 word summary of the entire report
3. **Introduction**: Background, objectives, scope
4. **Methodology**: How the work was done (reproducible)
5. **Results**: Data, findings, visualizations
6. **Discussion**: Analysis, interpretation, implications
7. **Conclusion**: Key takeaways, future work
8. **References**: Properly cited sources

Best practices: Use active voice, be specific with numbers, include visuals, and always proofread.', 'neha@bits-pilani.ac.in', TRUE
FROM doubts WHERE title LIKE 'How to write an effective technical report%';

-- Doubt 7: Normal vs Poisson
INSERT INTO responses (doubt_uuid, content, responser_email, likes, helpful_count)
SELECT uuid, 'Quick comparison:

**Normal Distribution**: Continuous, symmetric bell curve
- Use when: data clusters around a mean (heights, test scores)
- Parameters: μ (mean), σ (std dev)

**Poisson Distribution**: Discrete, counts of events
- Use when: counting events in a fixed interval (calls/hour, defects/batch)
- Parameter: λ (average rate)

Key rule: If you''re counting occurrences of rare events in a fixed interval, use Poisson. If you''re measuring a continuous variable with symmetric spread, use Normal.', 'ananya@student.com', 7, 5
FROM doubts WHERE title LIKE 'Probability%';

-- Doubt 8: Cross-cultural communication
INSERT INTO responses (doubt_uuid, content, responser_email, is_faculty_verified)
SELECT uuid, 'Main cross-cultural communication challenges:

1. **Language Barriers**: Different native languages, idioms, accents
2. **High vs Low Context**: Some cultures are direct (German, Dutch), others indirect (Japanese, Indian)
3. **Non-verbal Differences**: Eye contact, gestures, personal space vary
4. **Time Perception**: Monochronic (punctual) vs polychronic (flexible)

Strategies to overcome:
- Use simple, clear language
- Avoid idioms and slang
- Confirm understanding frequently
- Learn basic cultural norms of your team
- Use written follow-ups after verbal meetings', 'neha@bits-pilani.ac.in', TRUE
FROM doubts WHERE title LIKE 'Cross-cultural%';

-- Doubt 9: Differential Equations (resolved)
INSERT INTO responses (doubt_uuid, content, responser_email, is_faculty_verified, is_resolved)
SELECT uuid, 'First-order ODE methods:

1. **Separable**: dy/dx = f(x)·g(y) → separate and integrate both sides
2. **Exact**: M(x,y)dx + N(x,y)dy = 0 where ∂M/∂y = ∂N/∂x
3. **Integrating Factor**: For dy/dx + P(x)y = Q(x), multiply by μ(x) = e^(∫P dx)
4. **Homogeneous**: Use substitution y = vx

Decision tree:
- Can you separate variables? → Separable
- Is it in linear form? → Integrating Factor
- Check if exact → Exact method
- y/x pattern → Homogeneous substitution', 'arjun@bits-pilani.ac.in', TRUE, TRUE
FROM doubts WHERE title LIKE 'Differential equations%';

-- Doubt 10: Presentation skills
INSERT INTO responses (doubt_uuid, content, responser_email, likes, helpful_count)
SELECT uuid, 'Key presentation tips for working professionals:

1. **Structure**: Follow the Tell-Show-Tell pattern (intro, body, summary)
2. **10-20-30 Rule** (Guy Kawasaki): 10 slides, 20 minutes, 30pt font minimum
3. **Storytelling**: Start with a hook or real-world scenario
4. **Visual Aids**: Use diagrams over text-heavy slides
5. **Practice**: Record yourself, time your delivery
6. **Q&A**: Prepare for likely questions

For technical presentations: always start with the why before the how.', 'priya@student.com', 4, 3
FROM doubts WHERE title LIKE 'Presentation skills%';

-- ═══════════════════════════ SYNC RESPONSE COUNTS ═══════════════════════════

UPDATE doubts d SET response_count = (
  SELECT COUNT(*) FROM responses r WHERE r.doubt_uuid = d.uuid
);

-- ═══════════════════════════ NOTIFICATIONS ═══════════════════════════

INSERT INTO notifications (user_id, user_role, title, message, type, related_doubt_id) VALUES
('ananya@student.com', 'student', 'Your doubt was answered!', 'Dr. Neha Singh answered your doubt about business communication strategies.', 'response', (SELECT uuid::text FROM doubts WHERE title = 'Effective business communication strategies')),
('ananya@student.com', 'student', 'Doubt resolved', 'Your doubt about business communication strategies has been marked as resolved.', 'resolved', (SELECT uuid::text FROM doubts WHERE title = 'Effective business communication strategies')),
('sai@student.com', 'student', 'New response on your doubt', 'Dr. Raj Kumar answered your doubt about integration by parts.', 'response', (SELECT uuid::text FROM doubts WHERE title = 'Integration by Parts – step by step')),
('priya@student.com', 'student', 'Doubt resolved', 'Your doubt about eigenvalues and eigenvectors has been marked as resolved.', 'resolved', (SELECT uuid::text FROM doubts WHERE title LIKE 'Eigenvalues%')),
('vikram@student.com', 'student', 'Doubt resolved', 'Your differential equations doubt has been marked as resolved by Dr. Arjun Rao.', 'resolved', (SELECT uuid::text FROM doubts WHERE title LIKE 'Differential equations%')),
(NULL, 'faculty', 'New doubts need attention', '5 new doubts have been posted across your subjects this week.', 'info', NULL),
(NULL, 'student', 'Welcome to WILP Nexus!', 'This platform helps differently-abled working professionals clear their academic doubts.', 'info', NULL);

-- ═══════════════════════════ FEEDBACK ═══════════════════════════

INSERT INTO feedback (user_email, category, content, rating) VALUES
('ananya@student.com', 'Accessibility', 'The screen reader support is excellent! The text-based responses are very helpful.', 5),
('sai@student.com', 'Feature Request', 'Would be great to have voice-to-text for posting doubts.', 4),
('meera@student.com', 'General', 'Faculty responses are very detailed and helpful. Love the platform!', 5);

-- ═══════════════════════════ RESPONSE FEEDBACK ═══════════════════════════

INSERT INTO response_feedback (response_uuid, rating, comment)
SELECT r.uuid, 5, 'Very clear and practical explanation!'
FROM responses r
JOIN doubts d ON d.uuid = r.doubt_uuid
WHERE d.title = 'Understanding Quadratic Equations'
  AND r.responser_email = 'raj@bits-pilani.ac.in'
LIMIT 1;

INSERT INTO response_feedback (response_uuid, rating, comment)
SELECT r.uuid, 5, 'The communication strategies breakdown was perfect.'
FROM responses r
JOIN doubts d ON d.uuid = r.doubt_uuid
WHERE d.title = 'Effective business communication strategies'
  AND r.responser_email = 'neha@bits-pilani.ac.in'
LIMIT 1;

-- ═══════════════════════════ DONE ═══════════════════════════
SELECT 'Reseed complete!' AS status,
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM subjects) AS subjects,
       (SELECT COUNT(*) FROM doubts) AS doubts,
       (SELECT COUNT(*) FROM responses) AS responses;
