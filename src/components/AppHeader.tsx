import { Moon, Sun, Sparkles } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

export function AppHeader() {
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <header className="flex items-center justify-between py-4">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 gradient-primary rounded-full flex items-center justify-center">
          <Sparkles className="h-4 w-4 text-primary-foreground" />
        </div>
        <span className="font-sans font-semibold text-lg text-foreground">Mindful Muse</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="w-9 h-9 rounded-full border border-border hover:border-primary/40 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all hover:bg-accent"
          aria-label="Toggle dark mode"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
        {user && (
          <button
            onClick={handleSignOut}
            className="px-3 py-2 text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground rounded-full border border-border hover:border-primary/40 transition-all"
          >
            Sign Out
          </button>
        )}
      </div>
    </header>
  );
}
