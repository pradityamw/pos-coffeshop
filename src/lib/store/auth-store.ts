import { create } from 'zustand';
import { Profile } from '@/types';
import { supabase } from '@/lib/supabase';

interface AuthState {
  profile: Profile | null;
  loading: boolean;
  initialized: boolean;
  setProfile: (profile: Profile | null) => void;
  setLoading: (loading: boolean) => void;
  initialize: () => Promise<Profile | null>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  profile: null,
  loading: true,
  initialized: false,
  setProfile: (profile) => set({ profile }),
  setLoading: (loading) => set({ loading }),
  initialize: async () => {
    set({ loading: true });
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single();
        
        if (profile) {
          const profileData = profile as Profile;
          set({ profile: profileData });
          return profileData;
        }
      }
      set({ profile: null });
      return null;
    } catch (err) {
      console.error('Error initializing auth store:', err);
      set({ profile: null });
      return null;
    } finally {
      set({ loading: false, initialized: true });
    }
  },
  logout: async () => {
    await supabase.auth.signOut();
    set({ profile: null });
  },
}));
