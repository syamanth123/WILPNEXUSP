import { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Camera } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';

interface EditProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isFacultyOrTA: boolean;
  initialData: {
    name: string;
    email: string;
    jobTitle: string;
    industry: string;
    semester?: string;
    department?: string;
    subjects: string[];
    program?: string;
    avatarUrl?: string;
    avatarInitials?: string;
  };
  onSave: (data: {
    name: string;
    email: string;
    job_title: string | null;
    industry: string | null;
    semester: string | null;
    department: string | null;
    subjects: string[];
    program: string | null;
    avatar: string;
    avatar_url: string | null;
  }) => void;
  isSaving?: boolean;
}

const semesters = ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5', 'Sem 6', 'Sem 7', 'Sem 8'];

const EditProfileDialog = ({ open, onOpenChange, isFacultyOrTA, initialData, onSave, isSaving }: EditProfileDialogProps) => {
  const [formData, setFormData] = useState(initialData);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(initialData.avatarUrl || null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setFormData(initialData);
      setAvatarPreview(initialData.avatarUrl || null);
    }
  }, [open, initialData]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image must be under 2MB');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const data = await api<{ url: string }>('/profiles/avatar', {
        method: 'POST',
        body: formData,
      });

      setAvatarPreview(data.url);
      setFormData(prev => ({ ...prev, avatarUrl: data.url }));
      toast.success('Photo uploaded');
    } catch {
      toast.error('Failed to upload photo');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = () => {
    if (!formData.name.trim() || !formData.email.trim()) return;
    const initials = formData.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    onSave({
      name: formData.name.trim(),
      email: formData.email.trim(),
      job_title: formData.jobTitle?.trim() || null,
      industry: formData.industry?.trim() || null,
      semester: formData.semester || null,
      department: formData.department?.trim() || null,
      subjects: formData.subjects,
      program: (formData as any).program?.trim() || null,
      avatar: initials,
      avatar_url: avatarPreview || null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Profile</DialogTitle>
          <DialogDescription>Update your details used across the platform.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Avatar Upload */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative group cursor-pointer" onClick={() => fileInputRef.current?.click()}>
              <Avatar className="w-20 h-20">
                {avatarPreview ? (
                  <AvatarImage src={avatarPreview} alt="Profile photo" />
                ) : null}
                <AvatarFallback className="bg-primary text-primary-foreground text-xl font-semibold">
                  {formData.avatarInitials || formData.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
                </AvatarFallback>
              </Avatar>
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="w-5 h-5 text-white" />
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarUpload}
            />
            <span className="text-xs text-muted-foreground">
              {uploading ? 'Uploading...' : 'Click to change photo'}
            </span>
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">Full Name *</Label>
            <Input id="name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Enter your full name" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email *</Label>
            <Input id="email" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} placeholder="Enter your email" />
          </div>

          {isFacultyOrTA ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="department">Department</Label>
                <Input id="department" value={formData.department || ''} onChange={(e) => setFormData({ ...formData, department: e.target.value })} placeholder="e.g. Department of Management" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="subjects">Subjects (comma-separated)</Label>
                <Input id="subjects" value={formData.subjects.join(', ')} onChange={(e) => setFormData({ ...formData, subjects: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} placeholder="e.g. Management, Business Analytics" />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="jobTitle">Job Title & Company</Label>
                <Input id="jobTitle" value={formData.jobTitle} onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })} placeholder="e.g. Software Engineer at TCS" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="program">Program</Label>
                <Input id="program" value={(formData as any).program || ''} onChange={(e) => setFormData({ ...formData, program: e.target.value } as any)} placeholder="e.g. MBA Business Analytics" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="industry">Industry</Label>
                <Input id="industry" value={formData.industry} onChange={(e) => setFormData({ ...formData, industry: e.target.value })} placeholder="e.g. IT Services" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="semester">Current Semester</Label>
                <Select value={formData.semester || ''} onValueChange={(val) => setFormData({ ...formData, semester: val })}>
                  <SelectTrigger><SelectValue placeholder="Select semester" /></SelectTrigger>
                  <SelectContent>
                    {semesters.map((sem) => (
                      <SelectItem key={sem} value={sem}>{sem}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={isSaving || uploading}>{isSaving ? 'Saving...' : 'Save Changes'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EditProfileDialog;
