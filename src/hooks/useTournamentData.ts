import { useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  TOURNAMENT_ID,
  type ExpenseDoc,
  type GameDoc,
  type PaymentDoc,
  type PlayerDoc,
  type TournamentDoc,
} from '../types/tournament';

export interface TournamentDataState {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  tournament: TournamentDoc | null;
  players: PlayerDoc[];
  games: GameDoc[];
  payments: PaymentDoc[];
  expenses: ExpenseDoc[];
  error: string | null;
  signInAdmin: () => Promise<void>;
  signOutAdmin: () => Promise<void>;
  clearError: () => void;
}

export function useTournamentData(): TournamentDataState {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<TournamentDoc | null>(null);
  const [players, setPlayers] = useState<PlayerDoc[]>([]);
  const [games, setGames] = useState<GameDoc[]>([]);
  const [payments, setPayments] = useState<PaymentDoc[]>([]);
  const [expenses, setExpenses] = useState<ExpenseDoc[]>([]);
  const [error, setError] = useState<string | null>(null);

  // 1. Auth listener & admin verification
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      const isBootstrapped =
        currentUser.email === BOOTSTRAPPED_ADMIN_EMAIL &&
        currentUser.emailVerified;

      if (isBootstrapped) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
        setIsAdmin(adminSnap.exists());
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubAuth();
  }, []);

  // 2. Public real-time listeners (Tournament, Players, Games)
  useEffect(() => {
    if (!authReady) return;

    const tournamentPath = `tournaments/${TOURNAMENT_ID}`;
    const playersPath = `tournaments/${TOURNAMENT_ID}/players`;
    const gamesPath = `tournaments/${TOURNAMENT_ID}/games`;

    let tournamentLoaded = false;
    let playersLoaded = false;
    let gamesLoaded = false;

    const checkDone = () => {
      if (tournamentLoaded && playersLoaded && gamesLoaded) {
        setLoading(false);
      }
    };

    const unsubTournament = onSnapshot(
      doc(db, 'tournaments', TOURNAMENT_ID),
      (snap) => {
        setTournament(snap.exists() ? (snap.data() as TournamentDoc) : null);
        tournamentLoaded = true;
        checkDone();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, tournamentPath);
        } catch (wrapped) {
          setError(wrapped instanceof Error ? wrapped.message : String(wrapped));
        }
        setLoading(false);
      }
    );

    const playersQuery = query(
      collection(db, 'tournaments', TOURNAMENT_ID, 'players'),
      where('isPublic', '==', true)
    );
    const unsubPlayers = onSnapshot(
      playersQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PlayerDoc);
        list.sort((a, b) => a.groupIndex - b.groupIndex || a.seatIndex - b.seatIndex);
        setPlayers(list);
        playersLoaded = true;
        checkDone();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, playersPath);
        } catch (wrapped) {
          setError(wrapped instanceof Error ? wrapped.message : String(wrapped));
        }
        setLoading(false);
      }
    );

    const gamesQuery = query(
      collection(db, 'tournaments', TOURNAMENT_ID, 'games'),
      where('isPublic', '==', true)
    );
    const unsubGames = onSnapshot(
      gamesQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as GameDoc);
        setGames(list);
        gamesLoaded = true;
        checkDone();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, gamesPath);
        } catch (wrapped) {
          setError(wrapped instanceof Error ? wrapped.message : String(wrapped));
        }
        setLoading(false);
      }
    );

    return () => {
      unsubTournament();
      unsubPlayers();
      unsubGames();
    };
  }, [authReady]);

  // 3. Admin-only private real-time listeners (Payments & Pizza/Drinks Expenses)
  useEffect(() => {
    if (!authReady || !user || !isAdmin || !tournament) {
      setPayments([]);
      setExpenses([]);
      return;
    }

    const paymentsPath = `tournaments/${TOURNAMENT_ID}/payments`;
    const expensesPath = `tournaments/${TOURNAMENT_ID}/expenses`;

    const unsubPayments = onSnapshot(
      collection(db, 'tournaments', TOURNAMENT_ID, 'payments'),
      (snap) => {
        setPayments(snap.docs.map((d) => d.data() as PaymentDoc));
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, paymentsPath);
        } catch (wrapped) {
          setError(wrapped instanceof Error ? wrapped.message : String(wrapped));
        }
      }
    );

    const unsubExpenses = onSnapshot(
      collection(db, 'tournaments', TOURNAMENT_ID, 'expenses'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ExpenseDoc);
        list.sort((a, b) => {
          const aSec = a.createdAt?.seconds ?? 0;
          const bSec = b.createdAt?.seconds ?? 0;
          return bSec - aSec;
        });
        setExpenses(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, expensesPath);
        } catch (wrapped) {
          setError(wrapped instanceof Error ? wrapped.message : String(wrapped));
        }
      }
    );

    return () => {
      unsubPayments();
      unsubExpenses();
    };
  }, [authReady, user, isAdmin, tournament]);

  const signInAdmin = async () => {
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setError('התחברות עם Google נכשלה. נסה שוב.');
      }
    }
  };

  const signOutAdmin = async () => {
    setError(null);
    await signOut(auth);
  };

  return {
    authReady,
    user,
    isAdmin,
    loading,
    tournament,
    players,
    games,
    payments,
    expenses,
    error,
    signInAdmin,
    signOutAdmin,
    clearError: () => setError(null),
  };
}
