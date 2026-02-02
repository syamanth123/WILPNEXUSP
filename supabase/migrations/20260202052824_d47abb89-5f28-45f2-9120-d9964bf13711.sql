-- Drop the old check constraint
ALTER TABLE public.notifications DROP CONSTRAINT notifications_type_check;

-- Add updated check constraint with more notification types
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check 
CHECK (type = ANY (ARRAY['doubt_answered'::text, 'doubt_assigned'::text, 'new_doubt'::text, 'mention'::text, 'system'::text, 'response'::text, 'resolved'::text, 'info_request'::text, 'verified'::text]));