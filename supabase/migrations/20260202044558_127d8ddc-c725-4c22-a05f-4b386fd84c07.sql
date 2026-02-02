-- Create doubts table
CREATE TABLE public.doubts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  subject TEXT NOT NULL,
  topic TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Concept', 'Assignment', 'Exam')),
  student_name TEXT NOT NULL,
  student_avatar TEXT NOT NULL,
  student_job_title TEXT,
  student_industry TEXT,
  semester TEXT,
  status TEXT NOT NULL DEFAULT 'unanswered' CHECK (status IN ('unanswered', 'answered', 'resolved')),
  response_count INTEGER NOT NULL DEFAULT 0,
  image_url TEXT,
  is_anonymous BOOLEAN DEFAULT false,
  collaborative_answer_content TEXT,
  collaborative_answer_updated_by TEXT,
  collaborative_answer_updated_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create responses table
CREATE TABLE public.responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doubt_id UUID NOT NULL REFERENCES public.doubts(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  responder_name TEXT NOT NULL,
  responder_job_title TEXT,
  responder_industry TEXT,
  responder_type TEXT NOT NULL CHECK (responder_type IN ('teacher', 'peer', 'ai')),
  responder_avatar TEXT NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  is_liked BOOLEAN DEFAULT false,
  is_resolved BOOLEAN DEFAULT false,
  helpful_count INTEGER NOT NULL DEFAULT 0,
  is_helpful_clicked BOOLEAN DEFAULT false,
  is_faculty_verified BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.doubts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responses ENABLE ROW LEVEL SECURITY;

-- RLS policies for doubts
CREATE POLICY "Anyone can view doubts" ON public.doubts FOR SELECT USING (true);
CREATE POLICY "Anyone can insert doubts" ON public.doubts FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update doubts" ON public.doubts FOR UPDATE USING (true);

-- RLS policies for responses
CREATE POLICY "Anyone can view responses" ON public.responses FOR SELECT USING (true);
CREATE POLICY "Anyone can insert responses" ON public.responses FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update responses" ON public.responses FOR UPDATE USING (true);

-- Enable realtime for both tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.doubts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.responses;

-- Create trigger to update response_count on responses table changes
CREATE OR REPLACE FUNCTION public.update_doubt_response_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.doubts SET response_count = response_count + 1 WHERE id = NEW.doubt_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.doubts SET response_count = response_count - 1 WHERE id = OLD.doubt_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER update_response_count
AFTER INSERT OR DELETE ON public.responses
FOR EACH ROW EXECUTE FUNCTION public.update_doubt_response_count();

-- Seed initial data
INSERT INTO public.doubts (id, title, description, subject, topic, category, student_name, student_avatar, student_job_title, student_industry, semester, status, response_count, image_url, collaborative_answer_content, collaborative_answer_updated_by, collaborative_answer_updated_at) VALUES
('11111111-1111-1111-1111-111111111111', 'Understanding Quadratic Equations', 'I am having trouble understanding how to solve quadratic equations using the quadratic formula. Can someone explain the steps clearly?', 'Mathematics', 'Algebra', 'Concept', 'Harshita Sharma', 'HS', 'Quality Analyst at HCL', 'WILP', 'Sem 3', 'answered', 2, 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=400&h=300&fit=crop', 'The quadratic formula states that for any equation ax² + bx + c = 0, the solutions are x = (-b ± √(b²-4ac)) / 2a. The discriminant (b²-4ac) determines the nature of roots.', 'Deepanshu (Research Assistant)', now() - interval '1 hour'),
('22222222-2222-2222-2222-222222222222', 'Photosynthesis Process Confusion', 'What exactly happens during the light-dependent reactions of photosynthesis? I keep getting confused about the electron transport chain.', 'Biology', 'Plant Biology', 'Concept', 'Anonymous', 'AN', 'Software Engineer at L&T', 'WILP', 'Sem 2', 'resolved', 1, NULL, NULL, NULL, NULL),
('33333333-3333-3333-3333-333333333333', 'Essay Structure Help', 'I need help structuring my argumentative essay about climate change. What should be included in each paragraph?', 'English', 'Writing', 'Assignment', 'Sneha Reddy', 'SR', 'Business Analyst at Infosys', 'WILP', 'Sem 4', 'answered', 1, NULL, NULL, NULL, NULL),
('44444444-4444-4444-4444-444444444444', 'Integration by Parts', 'Can someone walk me through integration by parts with a complex example? I understand the formula but struggle with application.', 'Mathematics', 'Calculus', 'Exam', 'Rahul Verma', 'RV', 'Associate Consultant at TCS', 'WILP', 'Sem 1', 'unanswered', 0, 'https://images.unsplash.com/photo-1509228468518-180dd4864904?w=400&h=300&fit=crop', NULL, NULL, NULL),
('55555555-5555-5555-5555-555555555555', 'Chemical Bonding Types', 'What are the key differences between ionic, covalent, and metallic bonds? I keep mixing them up.', 'Chemistry', 'Chemical Bonding', 'Concept', 'Priya Nair', 'PN', 'Systems Engineer at Tech Mahindra', 'WILP', 'Sem 3', 'answered', 1, NULL, NULL, NULL, NULL);

-- Seed responses
INSERT INTO public.responses (doubt_id, content, responder_name, responder_job_title, responder_industry, responder_type, responder_avatar, likes, is_resolved, helpful_count, is_faculty_verified) VALUES
('11111111-1111-1111-1111-111111111111', 'The quadratic formula is x = (-b ± √(b²-4ac)) / 2a. Here''s how to apply it step by step: 1) Identify a, b, and c from your equation in the form ax² + bx + c = 0. 2) Substitute these values into the formula. 3) Simplify under the square root first. 4) Calculate both the positive and negative solutions.', 'Prof. Ambatipudi Vamsidhar', 'Department of Management', 'WILP', 'teacher', 'AV', 12, true, 8, true),
('11111111-1111-1111-1111-111111111111', 'I found it helpful to practice with simple examples first. Try solving x² - 5x + 6 = 0 using the quadratic formula. Here a=1, b=-5, c=6. Working through this step by step really helped me understand the process!', 'Aryan', 'Data Analyst at WIPRO', 'WILP', 'peer', 'AR', 8, false, 5, false),
('22222222-2222-2222-2222-222222222222', 'In light-dependent reactions: 1) Chlorophyll absorbs light energy. 2) Water molecules are split (photolysis), releasing oxygen. 3) Electrons move through the electron transport chain. 4) ATP and NADPH are produced. Think of it as the "photo" part of photosynthesis - it needs light to work!', 'Preeti Parimi', 'Research Associate', 'WILP', 'teacher', 'PP', 15, true, 12, true),
('33333333-3333-3333-3333-333333333333', 'For an argumentative essay: 1) Introduction with thesis statement, 2) Body paragraphs with evidence and reasoning, 3) Counter-arguments and rebuttals, 4) Conclusion summarizing your stance.', 'Dr. Mehta', 'English Professor', 'WILP', 'teacher', 'DM', 6, false, 4, true),
('55555555-5555-5555-5555-555555555555', 'Ionic bonds involve electron transfer between metals and non-metals. Covalent bonds share electrons between non-metals. Metallic bonds have a sea of delocalized electrons among metal atoms.', 'Chemistry TA', 'Teaching Assistant', 'WILP', 'teacher', 'CT', 10, false, 7, true);