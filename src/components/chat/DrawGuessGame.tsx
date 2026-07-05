import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Eraser, Trash2, Pencil, Clock, Trophy, Palette } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { invokeFunction } from '@/lib/invokeFunction';
import { toast } from 'sonner';

const FALLBACK_WORDS = ['Sun', 'Tree', 'Heart', 'Happy', 'Moon', 'Flower', 'Rain', 'Music', 'Star', 'Cloud', 'House', 'Cat', 'Dog', 'Fish', 'Bird', 'Book', 'Phone', 'Car', 'Smile', 'Love', 'River', 'Mountain', 'Beach', 'Fire', 'Snow'];
const ROUND_TIME = 30;
const MAX_ROUNDS = 3;

function getNextDrawerId(currentDrawerId: string, playerA: string, playerB: string): string {
  return currentDrawerId === playerA ? playerB : playerA;
}

// Cache AI-generated words
let aiWordsCache: string[] = [];

async function getAIWord(): Promise<string> {
  try {
    // Refill cache if empty
    if (aiWordsCache.length === 0) {
      const { data, error } = await invokeFunction('generate-draw-word', {
        body: { count: 10 },
      });
      if (!error && data?.words?.length > 0) {
        aiWordsCache = data.words;
      }
    }
    if (aiWordsCache.length > 0) {
      return aiWordsCache.pop()!;
    }
  } catch (e) {
    console.error('Failed to get AI word:', e);
  }
  return FALLBACK_WORDS[Math.floor(Math.random() * FALLBACK_WORDS.length)];
}

type DrawGuessGameProps = {
  sessionId: string;
  matchId: string;
  userId: string;
  partnerId: string;
  onClose: () => void;
};

type Point = { x: number; y: number };
type DrawingData = { points: Point[]; isErasing: boolean }[];

export function DrawGuessGame({ sessionId, matchId, userId, partnerId, onClose }: DrawGuessGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPlayer1, setIsPlayer1] = useState(true);
  const [isDrawer, setIsDrawer] = useState(false);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [currentWord, setCurrentWord] = useState('');
  const [guess, setGuess] = useState('');
  const [timeLeft, setTimeLeft] = useState(ROUND_TIME);
  const [round, setRound] = useState(1);
  const [myScore, setMyScore] = useState(0);
  const [partnerScore, setPartnerScore] = useState(0);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isErasing, setIsErasing] = useState(false);
  const [gameStatus, setGameStatus] = useState<'playing' | 'ended'>('playing');
  const [showResult, setShowResult] = useState(false);
  const [resultMessage, setResultMessage] = useState('');
  const [resultType, setResultType] = useState<'correct' | 'timeout'>('correct');
  const drawingDataRef = useRef<DrawingData>([]);
  const currentPathRef = useRef<Point[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load session and determine drawer/guesser roles before showing UI
  useEffect(() => {
    setSessionLoaded(false);

    const initGame = async () => {
      const { data: session } = await supabase
        .from('game_sessions')
        .select('*')
        .eq('id', sessionId)
        .single();

      if (!session) {
        setSessionLoaded(true);
        return;
      }

      const { data: match } = await supabase
        .from('matches')
        .select('user1_id')
        .eq('id', session.match_id)
        .single();

      const p1 = match?.user1_id === userId;
      const amDrawer = session.drawer_id === userId;

      setIsPlayer1(p1);
      setRound(session.current_round);
      setMyScore(p1 ? session.score_player1 : session.score_player2);
      setPartnerScore(p1 ? session.score_player2 : session.score_player1);
      setIsDrawer(amDrawer);

      if (session.status === 'completed') {
        setGameStatus('ended');
        setSessionLoaded(true);
        return;
      }

      if (amDrawer && session.current_word) {
        setCurrentWord(session.current_word);
      } else {
        setCurrentWord('');
      }

      const gameData = session.game_data as any || {};
      if (!amDrawer && gameData.drawing) {
        drawingDataRef.current = gameData.drawing;
        redrawCanvas();
      }

      setSessionLoaded(true);

      if (amDrawer && !session.current_word) {
        void getAIWord();
      }
    };
    initGame();
  }, [sessionId, userId]);

  // Subscribe to game updates
  useEffect(() => {
    const channel = supabase
      .channel(`draw-game-${sessionId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'game_sessions',
        filter: `id=eq.${sessionId}`,
      }, (payload: any) => {
        const session = payload.new;
        const gameData = session.game_data as any || {};

        setMyScore(isPlayer1 ? session.score_player1 : session.score_player2);
        setPartnerScore(isPlayer1 ? session.score_player2 : session.score_player1);

        if (session.status === 'completed') {
          // Show final result before ending
          if (gameData.roundResult) {
            showRoundResult(gameData.roundResult, gameData.answer);
            setTimeout(() => setGameStatus('ended'), 2000);
          } else {
            setGameStatus('ended');
          }
          return;
        }

        // Handle round result transition
        if (gameData.roundResult && gameData.roundResult !== 'none') {
          showRoundResult(gameData.roundResult, gameData.answer);
          // After showing result, update round state
          setTimeout(() => {
            setShowResult(false);
            setRound(session.current_round);
            setIsDrawer(session.drawer_id === userId);
            if (session.drawer_id === userId && session.current_word) {
              setCurrentWord(session.current_word);
            } else {
              setCurrentWord('');
            }
            drawingDataRef.current = [];
            redrawCanvas();
            setTimeLeft(ROUND_TIME);
          }, 2000);
          return;
        }

        setRound(session.current_round);
        setIsDrawer(session.drawer_id === userId);

        if (session.drawer_id === userId && session.current_word) {
          setCurrentWord(session.current_word);
        } else if (session.drawer_id !== userId) {
          setCurrentWord('');
        }

        // Sync drawing for guesser
        if (session.drawer_id !== userId && gameData.drawing) {
          drawingDataRef.current = gameData.drawing;
          redrawCanvas();
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [sessionId, userId, isPlayer1]);

  const showRoundResult = (type: string, answer?: string) => {
    if (type === 'correct') {
      setResultMessage('🎉 Correct!');
      setResultType('correct');
    } else {
      setResultMessage(`⏰ Time's up! The word was: ${answer || '???'}`);
      setResultType('timeout');
    }
    setShowResult(true);
  };

  // Timer
  useEffect(() => {
    if (gameStatus !== 'playing' || showResult) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          handleTimeout();
          return ROUND_TIME;
        }
        return t - 1;
      });
    }, 1000);

    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [gameStatus, isDrawer, showResult, round]);

  const handleTimeout = async () => {
    if (!isDrawer) return;

    const { data: session } = await supabase
      .from('game_sessions')
      .select('current_round, current_word, drawer_id')
      .eq('id', sessionId)
      .single();

    if (!session || session.drawer_id !== userId) return;
    const nextRound = session.current_round + 1;
    const word = session.current_word || currentWord;
    const nextDrawer = getNextDrawerId(session.drawer_id, userId, partnerId);

    if (nextRound > MAX_ROUNDS) {
      await supabase.from('game_sessions').update({
        status: 'completed',
        game_data: { drawing: [], roundResult: 'timeout', answer: word },
      }).eq('id', sessionId);
    } else {
      const newWord = await getAIWord();
      await supabase.from('game_sessions').update({
        current_round: nextRound,
        drawer_id: nextDrawer,
        current_word: newWord,
        game_data: { drawing: [], roundResult: 'timeout', answer: word },
      }).eq('id', sessionId);
    }
  };

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    drawingDataRef.current.forEach((stroke) => {
      if (stroke.points.length < 2) return;
      ctx.beginPath();
      ctx.strokeStyle = stroke.isErasing ? '#ffffff' : '#1a1a2e';
      ctx.lineWidth = stroke.isErasing ? 20 : 3;
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      stroke.points.forEach((point) => ctx.lineTo(point.x, point.y));
      ctx.stroke();
    });
  }, []);

  useEffect(() => {
    if (sessionLoaded && !isDrawer) {
      redrawCanvas();
    }
  }, [sessionLoaded, isDrawer, redrawCanvas]);

  const getCanvasPoint = (e: React.MouseEvent | React.TouchEvent): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawer) return;
    e.preventDefault();
    setIsDrawing(true);
    currentPathRef.current = [getCanvasPoint(e)];
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing || !isDrawer) return;
    e.preventDefault();
    const point = getCanvasPoint(e);
    currentPathRef.current.push(point);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;

    ctx.strokeStyle = isErasing ? '#ffffff' : '#1a1a2e';
    ctx.lineWidth = isErasing ? 20 : 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const points = currentPathRef.current;
    if (points.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(points[points.length - 2].x, points[points.length - 2].y);
      ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
      ctx.stroke();
    }
  };

  const stopDrawing = async () => {
    if (!isDrawing || !isDrawer) return;
    setIsDrawing(false);

    if (currentPathRef.current.length > 0) {
      drawingDataRef.current.push({
        points: [...currentPathRef.current],
        isErasing,
      });
      currentPathRef.current = [];

      await supabase.from('game_sessions').update({
        game_data: { drawing: drawingDataRef.current, roundResult: 'none' },
      }).eq('id', sessionId);
    }
  };

  const clearCanvas = async () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    drawingDataRef.current = [];

    if (isDrawer) {
      await supabase.from('game_sessions').update({
        game_data: { drawing: [], roundResult: 'none' },
      }).eq('id', sessionId);
    }
  };

  const submitGuess = async () => {
    if (!guess.trim() || isDrawer) return;

    const { data: session } = await supabase
      .from('game_sessions')
      .select('current_word, current_round, score_player1, score_player2, drawer_id')
      .eq('id', sessionId)
      .single();

    const actualWord = session?.current_word;
    if (!actualWord || !session || session.drawer_id === userId) {
      toast.error('Could not verify guess, try again!');
      setGuess('');
      return;
    }

    const isCorrect = guess.toLowerCase().trim() === actualWord.toLowerCase();

    if (isCorrect) {
      const nextRound = session.current_round + 1;
      const newScore1 = isPlayer1 ? session.score_player1 + 1 : session.score_player1;
      const newScore2 = !isPlayer1 ? session.score_player2 + 1 : session.score_player2;
      const nextDrawer = getNextDrawerId(session.drawer_id, userId, partnerId);

      if (nextRound > MAX_ROUNDS) {
        await supabase.from('game_sessions').update({
          status: 'completed',
          score_player1: newScore1,
          score_player2: newScore2,
          game_data: { drawing: [], roundResult: 'correct' },
        }).eq('id', sessionId);
      } else {
        const newWord = await getAIWord();
        await supabase.from('game_sessions').update({
          current_round: nextRound,
          drawer_id: nextDrawer,
          current_word: newWord,
          score_player1: newScore1,
          score_player2: newScore2,
          game_data: { drawing: [], roundResult: 'correct' },
        }).eq('id', sessionId);
      }
    } else {
      toast.error('Wrong guess, try again!');
    }
    setGuess('');
  };

  // Progress dots for rounds
  const RoundDots = () => (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: MAX_ROUNDS }, (_, i) => (
        <div
          key={i}
          className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
            i + 1 < round ? 'bg-primary scale-100' :
            i + 1 === round ? 'bg-primary scale-125 ring-2 ring-primary/30' :
            'bg-muted-foreground/20'
          }`}
        />
      ))}
    </div>
  );

  if (!sessionLoaded) {
    return (
      <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
        <div className="bg-card rounded-3xl p-8 shadow-2xl flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Starting game...</p>
        </div>
      </div>
    );
  }

  // End screen
  if (gameStatus === 'ended') {
    const iWon = myScore > partnerScore;
    const tie = myScore === partnerScore;

    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
      >
        <motion.div
          initial={{ scale: 0.8, y: 30 }}
          animate={{ scale: 1, y: 0 }}
          transition={{ type: 'spring', damping: 20 }}
          className="bg-card rounded-3xl p-6 sm:p-8 w-full max-w-sm text-center shadow-2xl"
        >
          <motion.div
            initial={{ rotate: -10, scale: 0 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ delay: 0.2, type: 'spring' }}
            className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-5 shadow-lg ${
              iWon ? 'bg-gradient-to-br from-yellow-400 to-orange-500' :
              tie ? 'bg-gradient-to-br from-blue-400 to-cyan-500' :
              'bg-gradient-to-br from-slate-400 to-slate-500'
            }`}
          >
            {iWon ? <Trophy className="h-10 w-10 text-white" /> :
             tie ? <Palette className="h-10 w-10 text-white" /> :
             <Palette className="h-10 w-10 text-white" />}
          </motion.div>

          <motion.h3
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="text-2xl font-sans font-semibold mb-2"
          >
            {tie ? "🤝 It's a Tie!" : iWon ? "🎉 You Won!" : "👏 Great Game!"}
          </motion.h3>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="text-muted-foreground mb-6"
          >
            {tie ? "Both artists played equally well!" : iWon ? "Your guesses were on point!" : "Your partner was a bit faster this time!"}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.5 }}
            className="flex justify-center gap-12 mb-8"
          >
            <div className="text-center">
              <div className={`text-4xl font-bold ${iWon || tie ? 'text-primary' : 'text-muted-foreground'}`}>
                {myScore}
              </div>
              <p className="text-sm text-muted-foreground mt-1">You</p>
            </div>
            <div className="text-center">
              <div className={`text-4xl font-bold ${!iWon && !tie ? 'text-primary' : 'text-muted-foreground'}`}>
                {partnerScore}
              </div>
              <p className="text-sm text-muted-foreground mt-1">Partner</p>
            </div>
          </motion.div>

          <Button onClick={onClose} size="lg" className="w-full gradient-primary border-0 text-lg">
            Back to Chat
          </Button>
        </motion.div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-3 sm:p-4"
    >
      <motion.div
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        className="bg-card rounded-3xl p-4 sm:p-5 w-full max-w-sm shadow-2xl max-h-[95vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <RoundDots />
            <div className="bg-primary/10 px-2.5 py-1 rounded-full">
              <span className="text-xs font-bold text-primary">R{round}/{MAX_ROUNDS}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full ${
              timeLeft <= 10 ? 'bg-destructive/10' : 'bg-muted'
            }`}>
              <Clock className={`h-3.5 w-3.5 ${timeLeft <= 10 ? 'text-destructive' : 'text-muted-foreground'}`} />
              <span className={`text-xs font-bold ${timeLeft <= 10 ? 'text-destructive animate-pulse' : 'text-muted-foreground'}`}>
                {timeLeft}s
              </span>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-accent transition-colors">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Score bar */}
        <div className="flex items-center justify-between bg-muted/50 rounded-xl px-4 py-2 mb-3">
          <div className="text-center">
            <span className="text-xs text-muted-foreground">You</span>
            <p className="text-lg font-bold text-primary">{myScore}</p>
          </div>
          <span className="text-xs font-bold text-muted-foreground">VS</span>
          <div className="text-center">
            <span className="text-xs text-muted-foreground">Partner</span>
            <p className="text-lg font-bold text-muted-foreground">{partnerScore}</p>
          </div>
        </div>

        {/* Word display for drawer */}
        {isDrawer && currentWord && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-primary/10 rounded-xl p-3 mb-3 text-center border border-primary/20"
          >
            <p className="text-xs text-muted-foreground">Draw this word:</p>
            <p className="font-bold text-primary text-xl">{currentWord}</p>
          </motion.div>
        )}

        {/* Role indicator */}
        <div className="text-center mb-2">
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${
            isDrawer ? 'bg-accent text-accent-foreground' : 'bg-secondary text-secondary-foreground'
          }`}>
            {isDrawer ? '🎨 Your turn to draw' : '🤔 Guess the drawing'}
          </span>
        </div>

        {/* Canvas */}
        <div className="relative bg-white rounded-2xl overflow-hidden mb-3 border-2 border-border shadow-inner">
          <canvas
            ref={canvasRef}
            width={300}
            height={220}
            className="w-full touch-none"
            style={{ aspectRatio: '300/220' }}
            onMouseDown={startDrawing}
            onMouseMove={draw}
            onMouseUp={stopDrawing}
            onMouseLeave={stopDrawing}
            onTouchStart={startDrawing}
            onTouchMove={draw}
            onTouchEnd={stopDrawing}
          />

          {/* Result overlay */}
          <AnimatePresence>
            {showResult && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className={`absolute inset-0 flex items-center justify-center ${
                  resultType === 'correct' ? 'bg-green-500/80' : 'bg-orange-500/80'
                }`}
              >
                <motion.div
                  initial={{ y: 20 }}
                  animate={{ y: 0 }}
                  className="text-center"
                >
                  <p className="text-white font-bold text-xl drop-shadow-lg">{resultMessage}</p>
                  <p className="text-white/80 text-sm mt-1">
                    {round < MAX_ROUNDS ? 'Next round starting...' : 'Game ending...'}
                  </p>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Drawing tools */}
        {isDrawer && (
          <div className="flex justify-center gap-2 mb-3">
            <Button
              size="sm"
              variant={!isErasing ? 'default' : 'outline'}
              onClick={() => setIsErasing(false)}
              className="rounded-xl"
            >
              <Pencil className="h-4 w-4 mr-1" /> Draw
            </Button>
            <Button
              size="sm"
              variant={isErasing ? 'default' : 'outline'}
              onClick={() => setIsErasing(true)}
              className="rounded-xl"
            >
              <Eraser className="h-4 w-4 mr-1" /> Erase
            </Button>
            <Button size="sm" variant="outline" onClick={clearCanvas} className="rounded-xl">
              <Trash2 className="h-4 w-4 mr-1" /> Clear
            </Button>
          </div>
        )}

        {/* Guess input */}
        {!isDrawer && (
          <div className="flex gap-2">
            <Input
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitGuess()}
              placeholder="Type your guess..."
              className="flex-1 rounded-xl"
            />
            <Button onClick={submitGuess} className="gradient-primary border-0 rounded-xl px-5">
              Guess
            </Button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
