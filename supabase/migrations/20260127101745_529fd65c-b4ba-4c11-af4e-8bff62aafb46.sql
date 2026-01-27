-- Create faculty_activities table to store real activity data
CREATE TABLE public.faculty_activities (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  faculty_id UUID NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('answered', 'verified', 'marked_faq', 'resolved', 'requested_info', 'assigned')),
  doubt_title TEXT NOT NULL,
  doubt_id UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create notifications table
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  user_role TEXT NOT NULL CHECK (user_role IN ('student', 'faculty', 'ta', 'admin')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('doubt_answered', 'doubt_assigned', 'new_doubt', 'mention', 'system')),
  is_read BOOLEAN NOT NULL DEFAULT false,
  related_doubt_id UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.faculty_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- RLS policies for faculty_activities (allow all reads for now, prototype mode)
CREATE POLICY "Anyone can view faculty activities" 
ON public.faculty_activities 
FOR SELECT 
USING (true);

CREATE POLICY "Anyone can insert faculty activities" 
ON public.faculty_activities 
FOR INSERT 
WITH CHECK (true);

-- RLS policies for notifications (allow all for prototype)
CREATE POLICY "Anyone can view notifications" 
ON public.notifications 
FOR SELECT 
USING (true);

CREATE POLICY "Anyone can insert notifications" 
ON public.notifications 
FOR INSERT 
WITH CHECK (true);

CREATE POLICY "Anyone can update notifications" 
ON public.notifications 
FOR UPDATE 
USING (true);

-- Enable realtime for notifications
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- Insert sample faculty activities for demo
INSERT INTO public.faculty_activities (faculty_id, action_type, doubt_title, created_at) VALUES
('00000000-0000-0000-0000-000000000001', 'answered', 'Laplace Transform Confusion', now() - interval '10 minutes'),
('00000000-0000-0000-0000-000000000001', 'verified', 'Integration by Parts', now() - interval '25 minutes'),
('00000000-0000-0000-0000-000000000001', 'marked_faq', 'Binary Search Implementation', now() - interval '1 hour'),
('00000000-0000-0000-0000-000000000001', 'requested_info', 'SQL Query Optimization', now() - interval '2 hours'),
('00000000-0000-0000-0000-000000000001', 'resolved', 'React State Management', now() - interval '3 hours');

-- Insert sample notifications for demo
INSERT INTO public.notifications (user_id, user_role, title, message, type, is_read) VALUES
('00000000-0000-0000-0000-000000000002', 'student', 'Doubt Answered', 'Your doubt about Laplace Transform has been answered', 'doubt_answered', false),
('00000000-0000-0000-0000-000000000002', 'student', 'New Response', 'Prof. Sharma replied to your question', 'doubt_answered', false),
('00000000-0000-0000-0000-000000000002', 'student', 'Welcome!', 'Welcome to WILP Nexus', 'system', true),
('00000000-0000-0000-0000-000000000001', 'faculty', 'New Doubt Assigned', 'A new doubt has been assigned to you', 'doubt_assigned', false),
('00000000-0000-0000-0000-000000000001', 'faculty', 'Urgent: Student Waiting', '3 students waiting for response on Calculus topic', 'new_doubt', false),
('00000000-0000-0000-0000-000000000001', 'faculty', 'TA Request', 'TA needs verification on an answer', 'system', false);