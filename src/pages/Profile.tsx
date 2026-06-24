import { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { User, Mail, Phone, Shield, LogOut, ChevronRight, Camera, ShieldCheck } from 'lucide-react';
import { useProfile, useUpdateProfile, useTrustedContact, useUpsertTrustedContact } from '@/hooks/useSupabase';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

export default function Profile() {
  const navigate = useNavigate();
  const { user, signOut, isAdmin } = useAuth();
  const { data: profile } = useProfile();
  const { data: trustedContact } = useTrustedContact();
  const updateProfile = useUpdateProfile();
  const upsertContact = useUpsertTrustedContact();

  const [fullName, setFullName] = useState('');
  const [tEmail, setTEmail] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const nameVal = fullName || profile?.full_name || '';
  const emailVal = tEmail || trustedContact?.trusted_email || '';
  const phoneVal = tPhone || trustedContact?.trusted_phone || '';

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const filePath = `${user.id}/avatar.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      await updateProfile.mutateAsync({ photo_url: publicUrl });
      toast.success('Profile photo updated');
    } catch (err: any) {
      toast.error(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleUpdateProfile = async () => {
    await updateProfile.mutateAsync({ full_name: nameVal });
    toast.success('Profile updated');
  };

  const handleUpdateContact = async () => {
    if (emailVal && emailVal.toLowerCase() === (user?.email || profile?.email || '').toLowerCase()) {
      toast.error('You cannot use your own email as wellness contact');
      return;
    }
    await upsertContact.mutateAsync({ trusted_email: emailVal, trusted_phone: phoneVal });
    toast.success('Contact updated');
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="pt-8 space-y-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-sans font-semibold">Profile</h1>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="card-journal p-6 flex items-center gap-4">
        <div className="relative group">
          <div className="w-16 h-16 rounded-full overflow-hidden gradient-primary flex items-center justify-center text-primary-foreground text-xl font-bold">
            {profile?.photo_url ? (
              <img src={profile.photo_url} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              (profile?.full_name || user?.email || '?').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
            )}
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-primary flex items-center justify-center text-primary-foreground shadow-md hover:scale-110 transition-transform"
          >
            <Camera className="h-3 w-3" />
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
        </div>
        <div>
          <h2 className="font-sans font-semibold text-lg">{profile?.full_name || 'User'}</h2>
          <p className="text-sm text-muted-foreground">{user?.email}</p>
          {isAdmin && <span className="text-xs text-primary font-medium">Admin</span>}
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card-journal p-5 space-y-4">
        <h3 className="font-sans font-semibold flex items-center gap-2">
          <User className="h-4 w-4 text-primary" /> Personal Information
        </h3>
        <div className="space-y-3">
          <div>
            <Label className="text-xs text-muted-foreground">Full Name</Label>
            <Input value={nameVal} onChange={e => setFullName(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Email</Label>
            <Input value={user?.email || ''} disabled className="mt-1" />
          </div>
        </div>
        <Button size="sm" className="gradient-primary text-primary-foreground border-0" onClick={handleUpdateProfile}>
          Save Changes
        </Button>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="card-journal p-5 space-y-4">
        <h3 className="font-sans font-semibold flex items-center gap-2">
          <Shield className="h-4 w-4 text-primary" /> Wellness Contact
        </h3>
        <p className="text-xs text-muted-foreground">This person will be notified if we detect a critical emotional risk.</p>
        <div className="space-y-3">
          <div>
            <Label className="text-xs text-muted-foreground">Email</Label>
            <div className="flex items-center gap-2 mt-1">
              <Mail className="h-4 w-4 text-muted-foreground" />
              <Input value={emailVal} onChange={e => setTEmail(e.target.value)} />
            </div>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Phone</Label>
            <div className="flex items-center gap-2 mt-1">
              <Phone className="h-4 w-4 text-muted-foreground" />
              <div className="flex items-center flex-1">
                <span className="flex items-center h-10 px-3 bg-muted border border-r-0 border-input rounded-l-full text-sm text-muted-foreground font-medium">+880</span>
                <Input 
                  value={phoneVal} 
                  onChange={e => setTPhone(e.target.value.replace(/[^0-9]/g, ''))} 
                  placeholder="1XXXXXXXXX"
                  className="rounded-l-none"
                  maxLength={11}
                />
              </div>
            </div>
          </div>
        </div>
        <Button size="sm" className="gradient-primary text-primary-foreground border-0" onClick={handleUpdateContact}>
          Update Contact
        </Button>
      </motion.div>

      {isAdmin && (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
          <Button variant="outline" className="w-full justify-between h-12" onClick={() => navigate('/admin')}>
            <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /> Admin Dashboard</span>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </motion.div>
      )}

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
        <Button variant="ghost" className="w-full justify-between text-destructive hover:text-destructive hover:bg-destructive/5 h-12" onClick={handleSignOut}>
          <span className="flex items-center gap-2"><LogOut className="h-4 w-4" /> Sign Out</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </motion.div>
    </div>
  );
}
