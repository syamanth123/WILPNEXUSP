import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { currentUser } from '@/data/mockData';

export interface ProfileData {
  id: string;
  name: string;
  email: string;
  avatar: string;
  avatar_url: string | null;
  role: string;
  job_title: string | null;
  industry: string | null;
  semester: string | null;
  department: string | null;
  subjects: string[];
  program: string | null;
}

const getProfileRole = () => {
  const role = currentUser.role;
  if (role === 'faculty' || role === 'ta' || role === 'admin') return 'faculty';
  return 'student';
};

export const useProfile = () => {
  const queryClient = useQueryClient();
  const profileRole = getProfileRole();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', profileRole],
    queryFn: async () => {
      const data = await api<ProfileData | null>(`/profiles?role=${profileRole}`);
      return data;
    },
  });

  const updateProfile = useMutation({
    mutationFn: async (updates: Partial<ProfileData>) => {
      if (!profile?.id) throw new Error('No profile found');
      await api(`/profiles/${profile.id}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', profileRole] });
      toast.success('Profile updated successfully');
    },
    onError: () => {
      toast.error('Failed to update profile');
    },
  });

  return { profile, isLoading, updateProfile };
};
