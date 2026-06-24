import { Outlet } from 'react-router-dom';
import { BottomNav } from '@/components/BottomNav';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppHeader } from '@/components/AppHeader';

export default function AppLayout() {
  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-background">
        <div className="border-b border-border/50">
          <div className="max-w-2xl mx-auto px-4">
            <AppHeader />
          </div>
        </div>
        <div className="pb-20 max-w-2xl mx-auto px-4">
          <Outlet />
        </div>
        <BottomNav />
      </div>
    </ProtectedRoute>
  );
}
