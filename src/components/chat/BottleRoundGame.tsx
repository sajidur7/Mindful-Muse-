import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Trophy, Loader2, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { invokeFunction } from '@/lib/invokeFunction';
import { toast } from 'sonner';

const MAX_ROUNDS = 5;

type QuizQuestion = {
  question: string;
  options: string[];
  correctIndex: number;
};

type GameData = {
  phase?: 'spinning' | 'loading' | 'answering' | 'result';
  rotation?: number;
  selectedPlayer?: string;
  question?: QuizQuestion;
  selectedAnswer?: number;
  isCorrect?: boolean;
  spinInitiator?: string;
  roundNumber?: number;
};

type BottleRoundGameProps = {
  sessionId: string;
  matchId: string;
  userId: string;
  partnerId: string;
  onClose: () => void;
};

export function BottleRoundGame({ sessionId, matchId, userId, partnerId, onClose }: BottleRoundGameProps) {
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'loading' | 'answering' | 'result' | 'ended'>('idle');
  const [spinRotation, setSpinRotation] = useState(0);
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<QuizQuestion | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [myScore, setMyScore] = useState(0);
  const [partnerScore, setPartnerScore] = useState(0);
  const [isPlayer1, setIsPlayer1] = useState(true);
  const [answering, setAnswering] = useState(false);
  const spinTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isChosen = selectedPlayer === userId;

  // Load initial session
  useEffect(() => {
    const loadSession = async () => {
      const { data: session } = await supabase
        .from('game_sessions')
        .select('*')
        .eq('id', sessionId)
        .single();

      if (!session) return;

      const { data: match } = await supabase
        .from('matches')
        .select('user1_id')
        .eq('id', session.match_id)
        .single();

      const p1 = match?.user1_id === userId;
      setIsPlayer1(p1);
      setRound(session.current_round);
      setMyScore(p1 ? session.score_player1 : session.score_player2);
      setPartnerScore(p1 ? session.score_player2 : session.score_player1);

      if (session.status === 'completed') {
        setPhase('ended');
        return;
      }

      const gameData = (session.game_data as GameData) || {};
      applyGameData(gameData);
    };

    loadSession();

    return () => {
      if (spinTimeoutRef.current) clearTimeout(spinTimeoutRef.current);
    };
  }, [sessionId, userId]);

  // Subscribe to realtime updates
  useEffect(() => {
    const channel = supabase
      .channel(`bottle-quiz-${sessionId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'game_sessions',
        filter: `id=eq.${sessionId}`,
      }, (payload: any) => {
        const session = payload.new;
        setRound(session.current_round);
        setMyScore(isPlayer1 ? session.score_player1 : session.score_player2);
        setPartnerScore(isPlayer1 ? session.score_player2 : session.score_player1);

        if (session.status === 'completed') {
          setPhase('ended');
          return;
        }

        const gameData = (session.game_data as GameData) || {};
        applyGameData(gameData);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [sessionId, isPlayer1]);

  const applyGameData = (gameData: GameData) => {
    if (gameData.phase === 'spinning') {
      setPhase('spinning');
      setSpinRotation(gameData.rotation || 0);
      setSelectedPlayer(null);
      setCurrentQuestion(null);
      setSelectedAnswer(null);
      setIsCorrect(null);
      setAnswering(false);
    } else if (gameData.phase === 'loading') {
      setPhase('loading');
      setSelectedPlayer(gameData.selectedPlayer || null);
      setAnswering(false);
    } else if (gameData.phase === 'answering') {
      setPhase('answering');
      setSelectedPlayer(gameData.selectedPlayer || null);
      setCurrentQuestion(gameData.question || null);
      setSelectedAnswer(null);
      setIsCorrect(null);
      setAnswering(false);
    } else if (gameData.phase === 'result') {
      setPhase('result');
      setSelectedPlayer(gameData.selectedPlayer || null);
      setCurrentQuestion(gameData.question || null);
      setSelectedAnswer(gameData.selectedAnswer ?? null);
      setIsCorrect(gameData.isCorrect ?? null);
      setAnswering(false);
    } else {
      // Empty game_data = idle, ready for next spin
      setPhase('idle');
      setSelectedPlayer(null);
      setCurrentQuestion(null);
      setSelectedAnswer(null);
      setIsCorrect(null);
      setAnswering(false);
    }
  };

  const spinBottle = useCallback(async () => {
    const chosenPlayer = Math.random() > 0.5 ? userId : partnerId;
    const rotation = 1440 + Math.floor(Math.random() * 720);

    setPhase('spinning');
    setSpinRotation(rotation);

    await supabase.from('game_sessions').update({
      game_data: { phase: 'spinning', rotation, spinInitiator: userId },
    }).eq('id', sessionId);

    spinTimeoutRef.current = setTimeout(async () => {
      await supabase.from('game_sessions').update({
        game_data: { phase: 'loading', selectedPlayer: chosenPlayer },
      }).eq('id', sessionId);

      try {
        const { data: currentSession } = await supabase
          .from('game_sessions')
          .select('current_round')
          .eq('id', sessionId)
          .single();

        const response = await invokeFunction('generate-quiz', {
          body: { roundNumber: currentSession?.current_round || 1 }
        });

        if (response.error) throw response.error;

        const question = response.data as QuizQuestion;

        await supabase.from('game_sessions').update({
          game_data: {
            phase: 'answering',
            selectedPlayer: chosenPlayer,
            question,
            roundNumber: currentSession?.current_round,
          },
        }).eq('id', sessionId);
      } catch (err) {
        console.error('Failed to fetch question:', err);
        toast.error('Failed to load question');
        const fallback: QuizQuestion = {
          question: "What is the largest ocean on Earth?",
          options: ["Atlantic", "Indian", "Arctic", "Pacific"],
          correctIndex: 3
        };
        await supabase.from('game_sessions').update({
          game_data: {
            phase: 'answering',
            selectedPlayer: chosenPlayer,
            question: fallback,
          },
        }).eq('id', sessionId);
      }
    }, 3500);
  }, [userId, partnerId, sessionId]);

  const submitAnswer = async (answerIndex: number) => {
    if (!currentQuestion || answering) return;
    setAnswering(true);

    const correct = answerIndex === currentQuestion.correctIndex;

    const { data: session } = await supabase
      .from('game_sessions')
      .select('score_player1, score_player2, match_id, current_round')
      .eq('id', sessionId)
      .single();

    if (!session) { setAnswering(false); return; }

    const { data: match } = await supabase
      .from('matches')
      .select('user1_id')
      .eq('id', session.match_id)
      .single();

    const p1 = match?.user1_id === userId;
    const newScore1 = p1 && correct ? session.score_player1 + 1 : session.score_player1;
    const newScore2 = !p1 && correct ? session.score_player2 + 1 : session.score_player2;

    await supabase.from('game_sessions').update({
      score_player1: newScore1,
      score_player2: newScore2,
      game_data: {
        phase: 'result',
        selectedPlayer,
        question: currentQuestion,
        selectedAnswer: answerIndex,
        isCorrect: correct,
      },
    }).eq('id', sessionId);

    // Auto-advance
    setTimeout(async () => {
      const nextRound = session.current_round + 1;

      if (nextRound > MAX_ROUNDS) {
        await supabase.from('game_sessions').update({
          status: 'completed',
        }).eq('id', sessionId);
      } else {
        await supabase.from('game_sessions').update({
          current_round: nextRound,
          game_data: {},
        }).eq('id', sessionId);
      }
    }, 2500);
  };

  // Round progress dots
  const RoundDots = () => (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: MAX_ROUNDS }, (_, i) => (
        <div
          key={i}
          className={`h-2.5 rounded-full transition-all duration-300 ${
            i + 1 < round ? 'w-2.5 bg-primary' :
            i + 1 === round ? 'w-6 bg-primary ring-2 ring-primary/30' :
            'w-2.5 bg-muted-foreground/20'
          }`}
        />
      ))}
    </div>
  );

  // End screen
  if (phase === 'ended') {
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
            <Trophy className="h-10 w-10 text-white" />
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
            className="text-muted-foreground mb-6 text-sm sm:text-base"
          >
            {tie ? "Both played equally well!" : iWon ? "Congratulations, quiz champion!" : "Your partner won this time!"}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.5 }}
            className="flex justify-center gap-10 sm:gap-12 mb-8"
          >
            <div className="text-center">
              <div className={`text-4xl font-bold ${iWon || tie ? 'text-primary' : 'text-muted-foreground'}`}>
                {myScore}
              </div>
              <p className="text-sm text-muted-foreground mt-1">You</p>
            </div>
            <div className="w-px bg-border" />
            <div className="text-center">
              <div className={`text-4xl font-bold ${!iWon && !tie ? 'text-primary' : 'text-muted-foreground'}`}>
                {partnerScore}
              </div>
              <p className="text-sm text-muted-foreground mt-1">Partner</p>
            </div>
          </motion.div>

          <Button onClick={onClose} size="lg" className="w-full gradient-primary border-0 text-lg rounded-xl">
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
        className="bg-card rounded-3xl p-4 sm:p-6 w-full max-w-md shadow-2xl max-h-[95vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex flex-col gap-2">
            <RoundDots />
            <div className="flex gap-3 text-sm">
              <span className="font-semibold text-primary">You: {myScore}</span>
              <span className="text-muted-foreground">Partner: {partnerScore}</span>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-accent transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Round indicator */}
        <div className="text-center mb-4">
          <span className="inline-flex items-center gap-1.5 bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-bold">
            <Zap className="h-3.5 w-3.5" />
            Round {round} of {MAX_ROUNDS}
          </span>
        </div>

        {/* Game Area */}
        <div className="flex flex-col items-center min-h-[280px] sm:min-h-[320px] justify-center">
          {/* Bottle */}
          {(phase === 'idle' || phase === 'spinning') && (
            <motion.div
              animate={{ rotate: phase === 'spinning' ? spinRotation : 0 }}
              transition={{ duration: 3.5, ease: [0.25, 0.1, 0.25, 1] }}
              className="text-6xl sm:text-7xl mb-6"
            >
              🍾
            </motion.div>
          )}

          {/* Idle State */}
          {phase === 'idle' && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center"
            >
              <p className="text-muted-foreground mb-4 text-sm sm:text-base">
                Spin the bottle to start!
              </p>
              <Button onClick={spinBottle} size="lg" className="gradient-primary border-0 px-8 rounded-xl">
                🎲 Spin to Play
              </Button>
            </motion.div>
          )}

          {/* Spinning State */}
          {phase === 'spinning' && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-lg text-muted-foreground animate-pulse"
            >
              Spinning...
            </motion.p>
          )}

          {/* Loading Question */}
          {phase === 'loading' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center w-full"
            >
              <motion.div
                initial={{ y: 10 }}
                animate={{ y: 0 }}
                className="bg-accent/50 rounded-2xl p-5 mb-4"
              >
                <p className="text-sm text-muted-foreground mb-1">Bottle chose:</p>
                <p className="font-bold text-primary text-xl">
                  {isChosen ? '👆 You!' : '👉 Your Partner'}
                </p>
              </motion.div>
              <div className="flex items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="text-sm">Loading question...</span>
              </div>
            </motion.div>
          )}

          {/* Answering State */}
          {phase === 'answering' && currentQuestion && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full"
            >
              <div className={`rounded-xl p-3 mb-4 text-center ${
                isChosen ? 'bg-primary/10 border border-primary/20' : 'bg-accent/50'
              }`}>
                <p className="font-bold text-sm">
                  {isChosen ? '👆 Your turn to answer!' : '👀 Waiting for partner...'}
                </p>
              </div>

              <div className="bg-primary/10 rounded-2xl p-4 sm:p-5 mb-4">
                <p className="font-semibold text-center leading-relaxed text-sm sm:text-base">{currentQuestion.question}</p>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {currentQuestion.options.map((option, idx) => (
                  <motion.button
                    key={idx}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.08 }}
                    onClick={() => isChosen && !answering && submitAnswer(idx)}
                    disabled={!isChosen || answering}
                    className={`p-3.5 text-left rounded-xl border-2 transition-all text-sm sm:text-base ${
                      isChosen && !answering
                        ? 'bg-background border-border hover:border-primary hover:bg-primary/5 cursor-pointer active:scale-[0.98]'
                        : 'bg-muted/30 border-border/50 cursor-not-allowed opacity-60'
                    }`}
                  >
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10 text-primary text-sm font-bold mr-3">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    {option}
                  </motion.button>
                ))}
              </div>

              {!isChosen && (
                <p className="text-xs text-center text-muted-foreground mt-4 animate-pulse">
                  ⏳ Waiting for your partner to answer...
                </p>
              )}
            </motion.div>
          )}

          {/* Result State */}
          {phase === 'result' && currentQuestion && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', damping: 10 }}
                className={`w-20 h-20 rounded-full mx-auto mb-4 flex items-center justify-center text-4xl ${
                  isCorrect ? 'bg-green-500/20' : 'bg-red-500/20'
                }`}
              >
                {isCorrect ? '✅' : '❌'}
              </motion.div>

              <h3 className={`text-xl font-bold mb-2 ${isCorrect ? 'text-green-600' : 'text-red-600'}`}>
                {isCorrect ? 'Correct! +1 point' : 'Wrong!'}
              </h3>

              <p className="text-muted-foreground mb-2 text-sm sm:text-base">
                The answer was: <span className="font-semibold text-foreground">{currentQuestion.options[currentQuestion.correctIndex]}</span>
              </p>

              {selectedAnswer !== null && !isCorrect && (
                <p className="text-xs text-muted-foreground mb-3">
                  Selected: {currentQuestion.options[selectedAnswer]}
                </p>
              )}

              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground mt-3">
                <Loader2 className="h-4 w-4 animate-spin" />
                {round >= MAX_ROUNDS ? 'Calculating final results...' : `Round ${round + 1} starting soon...`}
              </div>
            </motion.div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
