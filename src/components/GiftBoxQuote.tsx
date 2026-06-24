import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Gift, Bookmark, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface GiftBoxQuoteProps {
  quote: string;
  onSaveQuote: () => void;
}

export function GiftBoxQuote({ quote, onSaveQuote }: GiftBoxQuoteProps) {
  const [isOpened, setIsOpened] = useState(false);

  return (
    <div className="flex flex-col items-center">
      <AnimatePresence mode="wait">
        {!isOpened ? (
          <motion.button
            key="gift"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.3, rotate: 15 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20 }}
            onClick={() => setIsOpened(true)}
            className="relative group cursor-pointer focus:outline-none"
          >
            {/* Glow pulse behind box */}
            <motion.div
              className="absolute inset-0 rounded-3xl bg-primary/20 blur-xl"
              animate={{ scale: [1, 1.2, 1], opacity: [0.4, 0.7, 0.4] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            />

            <div className="relative w-28 h-28 rounded-2xl bg-primary flex items-center justify-center shadow-glow group-hover:scale-105 transition-transform">
              {/* Ribbon */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="absolute w-full h-3 bg-primary-foreground/30 top-1/2 -translate-y-1/2 rounded-full" />
                <div className="absolute h-full w-3 bg-primary-foreground/30 left-1/2 -translate-x-1/2 rounded-full" />
              </div>
              {/* Bow */}
              <motion.div
                animate={{ rotate: [0, -5, 5, 0] }}
                transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute -top-3"
              >
                <div className="w-10 h-5 bg-primary-foreground/40 rounded-full" />
              </motion.div>
              <Gift className="h-10 w-10 text-primary-foreground relative z-10" />
            </div>

            <motion.p
              className="mt-4 text-sm font-medium text-primary text-center w-full flex items-center justify-center gap-1"
              animate={{ opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Tap to reveal your quote
            </motion.p>
          </motion.button>
        ) : (
          <motion.div
            key="quote"
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 20, delay: 0.1 }}
            className="w-full card-journal p-6 text-center space-y-4 border-primary/20"
          >
            {/* Sparkle burst */}
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: [0, 1.5, 0] }}
              transition={{ duration: 0.6 }}
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
            >
              <Sparkles className="h-16 w-16 text-primary/30" />
            </motion.div>

            <Sparkles className="h-5 w-5 text-primary mx-auto" />
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Your Motivational Quote</p>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="text-base italic leading-relaxed font-sans font-semibold"
            >
              "{quote}"
            </motion.p>
            <Button variant="ghost" size="sm" className="text-primary" onClick={onSaveQuote}>
              <Bookmark className="h-4 w-4 mr-1" /> Save Quote
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
