import { motion, AnimatePresence } from 'framer-motion';
import { Pencil, Wine, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

type GameType = 'draw_guess' | 'bottle_round';

type GameInviteModalProps = {
  isOpen: boolean;
  gameType: GameType | null;
  onAccept: () => void;
  onDecline: () => void;
  loading?: boolean;
};

const gameInfo = {
  draw_guess: {
    name: 'Draw & Guess',
    icon: Pencil,
    color: 'text-primary',
  },
  bottle_round: {
    name: 'Bottle Round',
    icon: Wine,
    color: 'text-mood-hopeful',
  },
};

export function GameInviteModal({ isOpen, gameType, onAccept, onDecline, loading }: GameInviteModalProps) {
  if (!gameType) return null;
  
  const game = gameInfo[gameType];
  
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="bg-card rounded-2xl p-6 w-full max-w-xs shadow-xl text-center"
          >
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <game.icon className={`h-8 w-8 ${game.color}`} />
            </div>
            
            <h3 className="text-lg font-sans font-semibold mb-2">Game Invite!</h3>
            <p className="text-sm text-muted-foreground mb-1">
              Your partner invited you to play:
            </p>
            <p className="font-semibold text-primary mb-6">{game.name}</p>

            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={onDecline}
                disabled={loading}
                className="flex-1"
              >
                Decline
              </Button>
              <Button
                onClick={onAccept}
                disabled={loading}
                className="flex-1 gradient-primary border-0"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Accept'}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
