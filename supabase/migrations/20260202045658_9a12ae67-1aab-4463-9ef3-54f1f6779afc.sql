-- Create storage bucket for doubt attachments
INSERT INTO storage.buckets (id, name, public)
VALUES ('doubt-attachments', 'doubt-attachments', true);

-- Allow anyone to view attachments (public bucket)
CREATE POLICY "Anyone can view doubt attachments"
ON storage.objects FOR SELECT
USING (bucket_id = 'doubt-attachments');

-- Allow anyone to upload attachments
CREATE POLICY "Anyone can upload doubt attachments"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'doubt-attachments');

-- Allow anyone to update their attachments
CREATE POLICY "Anyone can update doubt attachments"
ON storage.objects FOR UPDATE
USING (bucket_id = 'doubt-attachments');

-- Allow anyone to delete attachments
CREATE POLICY "Anyone can delete doubt attachments"
ON storage.objects FOR DELETE
USING (bucket_id = 'doubt-attachments');