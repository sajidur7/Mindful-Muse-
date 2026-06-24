import { motion, AnimatePresence } from 'framer-motion';
import { X, Pencil, Wine } from 'lucide-react';
import { Button } from '@/components/ui/button';

type GameType = 'draw_guess' | 'bottle_round';

type GameSelectionPanelProps = {
  isOpen: boolean;
  onClose: () => void;
  onSelectGame: (game: GameType) => void;
  loading?: boolean;
};

const games = [
  {
    id: 'draw_guess' as GameType,
    name: 'Draw & Guess',
    description: 'One draws, one guesses. Take turns!',
    icon: Pencil,
    color: 'text-primary',
    bg: 'bg-primary/10',
  },
  {
    id: 'bottle_round' as GameType,
    name: 'Bottle Round',
    description: 'Spin the bottle & answer prompts',
    icon: Wine,
    color: 'text-mood-hopeful',
    bg: 'bg-mood-hopeful/10',
  },
];

export function GameSelectionPanel({ isOpen, onClose, onSelectGame, loading }: GameSelectionPanelProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="bg-card rounded-2xl p-6 w-full max-w-sm shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-sans font-semibold">🎮 Play Together</h3>
              <button onClick={onClose} className="p-1.5 rounded-full hover:bg-accent transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              {games.map((game) => (
                <button
                  key={game.id}
                  onClick={() => onSelectGame(game.id)}
                  disabled={loading}
                  className="w-full flex items-center gap-4 p-4 rounded-xl border border-border hover:border-primary/50 hover:bg-accent/50 transition-all text-left disabled:opacity-50"
                >
                  <div className={`w-12 h-12 rounded-xl ${game.bg} flex items-center justify-center`}>
                    <game.icon className={`h-6 w-6 ${game.color}`} />
                  </div>
                  <div>
                    <p className="font-semibold">{game.name}</p>
                    <p className="text-xs text-muted-foreground">{game.description}</p>
                  </div>
                </button>
              ))}
            </div>

            <p className="text-[11px] text-muted-foreground text-center mt-4">
              Your partner will receive an invite
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
