import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from "react";
import { fetchMatchResult, resolveSelection, triggerServerSettlement, fetchBatchFromSupabase } from "@/lib/betSettlement";
import { getLucky3WinningNumbers, getLucky3RoundInfo, calcLucky3Payout, LUCKY3_ROUND_DURATION } from "@/lib/lucky3";
import { auth, db } from "@/lib/firebase";
import { COUNTRIES, getCountry, getExchangeRate, getMinDeposit } from "@/lib/currency";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  deleteUser,
  User,
} from "firebase/auth";
import {
  doc, setDoc, getDoc, updateDoc, collection, query, where, getDocs, onSnapshot, addDoc, orderBy, serverTimestamp, Timestamp, writeBatch
} from "firebase/firestore";

export interface UserProfile {
  uid: string;
  email: string;
  phone: string;
  fullName: string;
  country: string;
  currency: string;
  balance: number;
  bonusBalance: number;
  createdAt: any;
}

export interface BetRecord {
  id: string;
  status: "pending" | "won" | "lost";
  type: "sportbook" | "virtual" | "lucky3" | "spinwin";
  totalOdds: number;
  stake: number;
  potentialWin: number;
  date: string;
  matches: { team1: string; team2: string; selection: string; odds: number; status: string; matchId?: number }[];
  // Lucky3 specific
  picks?: number[];
  roundId?: number;
  winningNumbers?: number[];
  matchedCount?: number;
}

export interface TransactionRecord {
  id: string;
  type: string;
  amount: number;
  date: string;
  method: string;
  status: string;
}

interface AuthContextType {
  isLoggedIn: boolean;
  user: User | null;
  profile: UserProfile | null;
  balance: number;
  bonusBalance: number;
  currency: string;
  loading: boolean;
  bets: BetRecord[];
  transactions: TransactionRecord[];
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, phone: string, password: string, fullName: string, country: string, currency: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  updateProfile: (data: Partial<Pick<UserProfile, "fullName" | "phone">>) => Promise<void>;
  updateCountry: (newCountryCode: string) => Promise<void>;
  deposit: (amount: number, phone: string) => Promise<void>;
  withdraw: (amount: number, phone: string) => Promise<void>;
  creditBalance: (amount: number, method: string) => Promise<void>;
  placeBet: (bet: Omit<BetRecord, "id" | "date">) => Promise<void>;
  placeLucky3Bet: (picks: number[], stake: number, roundId: number) => Promise<void>;
  placeSpinWinBet: (stake: number, multiplier: number) => Promise<void>;
  deleteBet: (betId: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  settleBet: (betId: string) => Promise<void>;
  cashoutBet: (betId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [bets, setBets] = useState<BetRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const settlingRef = useRef<Set<string>>(new Set());
  const betsRef = useRef<BetRecord[]>([]);

  // Listen to auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      try {
        if (firebaseUser) {
          const profileRef = doc(db, "users", firebaseUser.uid);
          const snap = await Promise.race([
            getDoc(profileRef),
            new Promise<null>(res => setTimeout(() => res(null), 8000)),
          ]);
          if (snap && snap.exists()) {
            setProfile({ uid: firebaseUser.uid, ...snap.data() } as UserProfile);
          }
        } else {
          setProfile(null);
          setBets([]);
          setTransactions([]);
        }
      } catch (_) {
      } finally {
        setLoading(false);
      }
    });
    return unsub;
  }, []);

  // Listen to profile changes
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (snap.exists()) {
        setProfile({ uid: user.uid, ...snap.data() } as UserProfile);
      }
    });
    return unsub;
  }, [user]);

  // Listen to bets and keep ref in sync
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "users", user.uid, "bets"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      const updated = snap.docs.map(d => ({ id: d.id, ...d.data() } as BetRecord));
      setBets(updated);
      betsRef.current = updated;
    });
    return unsub;
  }, [user]);

  // Listen to transactions
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "users", user.uid, "transactions"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      setTransactions(snap.docs.map(d => ({ id: d.id, ...d.data() } as TransactionRecord)));
    });
    return unsub;
  }, [user]);

  const login = async (emailOrPhone: string, password: string) => {
    let email = emailOrPhone.trim();
    // If it doesn't look like an email, treat it as a phone number
    if (!email.includes("@")) {
      const formatted = email.startsWith("+") ? email : `+256${email.replace(/^0/, "")}`;
      const phoneQuery = query(collection(db, "users"), where("phone", "==", formatted));
      const phoneSnap = await Promise.race([
        getDocs(phoneQuery),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Phone lookup timed out. Please use your email address to log in.")), 8000)),
      ]);
      if (phoneSnap.empty) {
        throw new Error("No account found with that phone number.");
      }
      email = phoneSnap.docs[0].data().email as string;
    }
    await signInWithEmailAndPassword(auth, email, password);
  };

  const register = async (email: string, phone: string, password: string, fullName: string, country: string, currency: string) => {
    const timeoutMs = 8000;
    const withTimeout = <T>(p: Promise<T>, fallback: T): Promise<T> =>
      Promise.race([p, new Promise<T>(res => setTimeout(() => res(fallback), timeoutMs))]);

    // Best-effort phone uniqueness check — skip if Firestore is slow/unavailable
    try {
      const phoneQuery = query(collection(db, "users"), where("phone", "==", phone));
      const phoneSnap = await withTimeout(getDocs(phoneQuery), null as any);
      if (phoneSnap && !phoneSnap.empty) {
        throw new Error("This phone number is already registered with another account.");
      }
    } catch (e: any) {
      // Re-throw only real "already registered" errors; ignore Firestore quota/network errors
      if (e.message?.includes("already registered")) throw e;
    }

    const cred = await createUserWithEmailAndPassword(auth, email, password);

    // Write profile — best-effort with timeout (Firebase SDK will retry internally)
    try {
      await withTimeout(
        setDoc(doc(db, "users", cred.user.uid), {
          email, phone, fullName: fullName.trim(), country, currency,
          balance: 0, bonusBalance: getMinDeposit(currency), createdAt: serverTimestamp(),
        }),
        undefined as any
      );
    } catch (_) {
      // Profile write failed or timed out — Firebase Auth user is created.
      // Schedule a retry so the profile gets written when Firestore recovers.
      setDoc(doc(db, "users", cred.user.uid), {
        email, phone, fullName: fullName.trim(), country, currency,
        balance: 0, bonusBalance: getMinDeposit(currency), createdAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const updateCountry = async (newCountryCode: string) => {
    if (!user || !profile) throw new Error("Not authenticated");
    const oldCurrency = profile.currency || getCountry(profile.country).currency;
    const newCountryData = getCountry(newCountryCode);
    const newCurrency = newCountryData.currency;
    let newBalance = profile.balance;
    let newBonusBalance = profile.bonusBalance;
    if (oldCurrency !== newCurrency && (profile.balance > 0 || profile.bonusBalance > 0)) {
      const rate = await getExchangeRate(oldCurrency, newCurrency);
      newBalance = Math.round(profile.balance * rate);
      newBonusBalance = Math.round(profile.bonusBalance * rate);
    }
    await updateDoc(doc(db, "users", user.uid), {
      country: newCountryCode,
      currency: newCurrency,
      balance: newBalance,
      bonusBalance: newBonusBalance,
    });
  };

  const logout = async () => { await signOut(auth); };

  const resetPassword = async (email: string) => { await sendPasswordResetEmail(auth, email); };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!user || !user.email) throw new Error("Not authenticated");
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  };

  const updateProfileFn = async (data: Partial<Pick<UserProfile, "fullName" | "phone">>) => {
    if (!user) throw new Error("Not authenticated");
    if (data.phone) {
      const phoneQuery = query(collection(db, "users"), where("phone", "==", data.phone));
      const phoneSnap = await getDocs(phoneQuery);
      const otherUsers = phoneSnap.docs.filter(d => d.id !== user.uid);
      if (otherUsers.length > 0) throw new Error("This phone number is already in use.");
    }
    await updateDoc(doc(db, "users", user.uid), data);
  };

  const addTransaction = (type: string, amount: number, method: string): void => {
    if (!user) return;
    // Fire-and-forget: never block bet placement on a transaction record write
    addDoc(collection(db, "users", user.uid, "transactions"), {
      type, amount, method, status: "Completed",
      date: new Date().toISOString().slice(0, 16).replace("T", " "),
      createdAt: serverTimestamp(),
    }).catch(() => {}); // silently drop if quota exceeded
  };

  const deposit = async (amount: number, phone: string) => {
    if (!user || !profile) throw new Error("Not authenticated");
    const newBalance = profile.balance + amount;
    await updateDoc(doc(db, "users", user.uid), { balance: newBalance });
    await addTransaction("Deposit", amount, `Mobile Money (${phone})`);
  };

  const creditBalance = async (amount: number, method: string) => {
    if (!user || !profile) throw new Error("Not authenticated");
    const newBalance = profile.balance + amount;
    await updateDoc(doc(db, "users", user.uid), { balance: newBalance });
    await addTransaction("Deposit", amount, method);
  };

  const withdraw = async (amount: number, phone: string) => {
    if (!user || !profile) throw new Error("Not authenticated");
    if (amount > profile.balance) throw new Error("Insufficient balance. Bonus funds cannot be withdrawn until you play and win.");
    const newBalance = profile.balance - amount;
    await updateDoc(doc(db, "users", user.uid), { balance: newBalance });
    await addTransaction("Withdrawal", -amount, `Mobile Money (${phone})`);
  };

  const placeBet = async (bet: Omit<BetRecord, "id" | "date">) => {
    if (!user || !profile) throw new Error("Not authenticated");
    const realBalance = profile.balance;
    const bonusBalance = profile.bonusBalance ?? 0;
    const totalAvailable = realBalance + bonusBalance;
    if (bet.stake > totalAvailable) throw new Error("Insufficient balance");

    let newRealBalance = realBalance;
    let newBonusBalance = bonusBalance;
    let usedBonus = 0;

    if (bet.stake <= realBalance) {
      newRealBalance -= bet.stake;
    } else {
      usedBonus = bet.stake - realBalance;
      newRealBalance = 0;
      newBonusBalance -= usedBonus;
    }

    // Atomic batch: deduct balance AND create bet in a single network round-trip
    // Prevents money being deducted without a bet being created
    const batch = writeBatch(db);
    const betRef = doc(collection(db, "users", user.uid, "bets"));
    batch.set(betRef, {
      ...bet, isBonus: usedBonus > 0, date: new Date().toISOString().slice(0, 10), createdAt: serverTimestamp(),
    });
    batch.update(doc(db, "users", user.uid), { balance: newRealBalance, bonusBalance: newBonusBalance });

    await batch.commit();

    addTransaction("Bet Placed", -bet.stake, usedBonus > 0 ? "Free Bet" : "Wallet");
  };

  const placeLucky3Bet = async (picks: number[], stake: number, roundId: number) => {
    if (!user || !profile) throw new Error("Not authenticated");
    const realBalance = profile.balance;
    const bonus = profile.bonusBalance ?? 0;
    if (stake > realBalance + bonus) throw new Error("Insufficient balance");

    let newReal = realBalance;
    let newBonus = bonus;
    if (stake <= realBalance) {
      newReal -= stake;
    } else {
      newBonus -= stake - realBalance;
      newReal = 0;
    }

    const potentialWin = stake * 5;
    await updateDoc(doc(db, "users", user.uid), { balance: newReal, bonusBalance: newBonus });
    await addDoc(collection(db, "users", user.uid, "bets"), {
      type: "lucky3",
      status: "pending",
      stake,
      potentialWin,
      picks,
      roundId,
      winningNumbers: [],
      matchedCount: null,
      totalOdds: 5,
      matches: [],
      isBonus: newBonus < bonus,
      date: new Date().toISOString().slice(0, 10),
      createdAt: serverTimestamp(),
    });
    await addTransaction("Lucky 3 Bet", -stake, "Wallet");
  };

  const placeSpinWinBet = async (stake: number, multiplier: number) => {
    if (!user || !profile) throw new Error("Not authenticated");
    const realBalance = profile.balance;
    const bonus = profile.bonusBalance ?? 0;
    if (stake > realBalance + bonus) throw new Error("Insufficient balance");

    let newReal = realBalance;
    let newBonus = bonus;
    if (stake <= realBalance) {
      newReal -= stake;
    } else {
      newBonus -= stake - realBalance;
      newReal = 0;
    }

    const payout = multiplier > 0 ? Math.round(stake * multiplier) : 0;
    const status = multiplier > 0 ? "won" : "lost";
    const finalBalance = newReal + payout;

    await updateDoc(doc(db, "users", user.uid), { balance: finalBalance, bonusBalance: newBonus });
    await addDoc(collection(db, "users", user.uid, "bets"), {
      type: "spinwin",
      status,
      stake,
      potentialWin: payout,
      totalOdds: multiplier,
      matches: [],
      date: new Date().toISOString().slice(0, 10),
      createdAt: serverTimestamp(),
    });
    if (payout > 0) {
      await addTransaction("Spin & Win", payout - stake, "Wallet");
    } else {
      await addTransaction("Spin & Win", -stake, "Wallet");
    }
  };

  const deleteBetFn = async (betId: string) => {
    if (!user) throw new Error("Not authenticated");
    const { deleteDoc: delDoc } = await import("firebase/firestore");
    await delDoc(doc(db, "users", user.uid, "bets", betId));
  };

  const settleBet = useCallback(async (betId: string) => {
    if (!user) return;
    // Prevent concurrent settlement of the same bet
    if (settlingRef.current.has(betId)) return;
    settlingRef.current.add(betId);

    try {
      const bet = betsRef.current.find(b => b.id === betId);
      if (!bet || bet.status !== "pending") return;

      const updatedMatches = [...bet.matches];

      for (let i = 0; i < updatedMatches.length; i++) {
        const m = updatedMatches[i];
        if (m.status !== "pending") continue;

        if (!m.matchId) {
          console.log(`[BetSettlement] Match ${i} has no matchId, skipping`);
          continue;
        }

        const result = await fetchMatchResult(m.matchId);
        if (!result) {
          console.log(`[BetSettlement] No result for matchId ${m.matchId}`);
          continue;
        }

        console.log(`[BetSettlement] Match ${m.matchId}: status="${result.matchStatus}" score=${result.homeScore}-${result.awayScore} selection="${m.selection}"`);

        const outcome = resolveSelection(m.selection, result);
        console.log(`[BetSettlement] Match ${m.matchId} resolved: ${outcome}`);

        if (outcome === "pending") continue;

        updatedMatches[i] = { ...m, status: outcome };
      }

      // Determine overall bet status
      const anyLost = updatedMatches.some(m => m.status === "lost");
      const allWon = updatedMatches.every(m => m.status === "won");

      let newStatus: "pending" | "won" | "lost" = "pending";
      if (anyLost) newStatus = "lost";
      else if (allWon) newStatus = "won";

      // Only update if something changed
      const hasChanges = updatedMatches.some((m, i) => m.status !== bet.matches[i].status) || newStatus !== bet.status;
      if (!hasChanges) return;

      console.log(`[BetSettlement] Bet ${betId} updating: ${bet.status} -> ${newStatus}`);

      // Update bet in Firestore
      const betRef = doc(db, "users", user.uid, "bets", betId);
      await updateDoc(betRef, { status: newStatus, matches: updatedMatches });

      // If won, credit wallet
      if (newStatus === "won") {
        // Re-read profile to get latest balance
        const profileSnap = await getDoc(doc(db, "users", user.uid));
        const currentBalance = profileSnap.exists() ? (profileSnap.data().balance || 0) : 0;
        const newBalance = currentBalance + bet.potentialWin;
        await updateDoc(doc(db, "users", user.uid), { balance: newBalance });
        await addTransaction("Bet Won", bet.potentialWin, "Wallet");
      }
    } finally {
      settlingRef.current.delete(betId);
    }
  }, [user]);

  // Cashout a pending bet
  const cashoutBet = useCallback(async (betId: string) => {
    if (!user || !profile) throw new Error("Not authenticated");
    const { calculateCashout } = await import("@/lib/betSettlement");

    const bet = bets.find(b => b.id === betId);
    if (!bet || bet.status !== "pending") throw new Error("Bet cannot be cashed out");

    const cashoutAmount = calculateCashout(bet.stake, bet.matches);
    if (cashoutAmount <= 0) throw new Error("Cashout not available for this bet");

    // Update bet status to "won" with cashout
    const betRef = doc(db, "users", user.uid, "bets", betId);
    await updateDoc(betRef, {
      status: "won",
      potentialWin: cashoutAmount,
      matches: bet.matches.map(m => ({ ...m, status: m.status === "pending" ? "cashout" : m.status })),
    });

    // Credit wallet - re-read latest balance
    const profileSnap = await getDoc(doc(db, "users", user.uid));
    const currentBalance = profileSnap.exists() ? (profileSnap.data().balance || 0) : 0;
    await updateDoc(doc(db, "users", user.uid), { balance: currentBalance + cashoutAmount });
    await addTransaction("Cashout", cashoutAmount, "Wallet");
  }, [user, profile, bets]);

  // VIRTUAL BET SETTLEMENT: polls every 1 second using Firestore vs_results
  const settleVirtualBet = useCallback(async (bet: BetRecord) => {
    if (!user) return;
    if (settlingRef.current.has(bet.id)) return;
    settlingRef.current.add(bet.id);

    try {
      const updatedMatches = [...bet.matches];
      let changed = false;

      for (let i = 0; i < updatedMatches.length; i++) {
        const m = updatedMatches[i];
        if (m.status !== "pending") continue;
        if (!m.matchId) continue;

        // Read from vs_results collection in Firestore
        const vsSnap = await getDoc(doc(db, "vs_results", String(m.matchId)));
        if (!vsSnap.exists()) continue;

        const vs = vsSnap.data();
        const ft = vs.result_ft as { home: number; away: number };
        if (ft == null) continue;

        // Virtual results are always finished — treat as FT
        const vsResult = {
          matchStatus: "FT",
          homeScore: ft.home,
          awayScore: ft.away,
          homeTeam: vs.home || "",
          awayTeam: vs.away || "",
        };

        const outcome = resolveSelection(m.selection, vsResult);
        if (outcome === "pending") continue;

        updatedMatches[i] = { ...m, status: outcome };
        changed = true;
      }

      const anyLost = updatedMatches.some(m => m.status === "lost");
      const allDone = updatedMatches.every(m => m.status !== "pending");
      const allWon = updatedMatches.every(m => m.status === "won");

      let newStatus: "pending" | "won" | "lost" = "pending";
      if (anyLost) newStatus = "lost";
      else if (allDone && allWon) newStatus = "won";
      else if (allDone) newStatus = "lost";

      if (!changed && newStatus === bet.status) return;

      const betRef = doc(db, "users", user.uid, "bets", bet.id);
      await updateDoc(betRef, { status: newStatus, matches: updatedMatches });

      if (newStatus === "won") {
        const profileSnap = await getDoc(doc(db, "users", user.uid));
        const currentBalance = profileSnap.exists() ? (profileSnap.data().balance || 0) : 0;
        await updateDoc(doc(db, "users", user.uid), { balance: currentBalance + bet.potentialWin });
        await addTransaction("Virtual Bet Won", bet.potentialWin, "Wallet");
      }
    } finally {
      settlingRef.current.delete(bet.id);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;

    const runVirtualSettlement = async () => {
      const pendingVirtual = betsRef.current.filter(
        b => b.status === "pending" && b.type === "virtual"
      );
      for (const bet of pendingVirtual) {
        try {
          await settleVirtualBet(bet);
        } catch {
          // silent — retries next tick
        }
      }
    };

    runVirtualSettlement();
    const interval = setInterval(runVirtualSettlement, 1000);
    return () => clearInterval(interval);
  }, [user, settleVirtualBet]);

  // GLOBAL POLLING: settle all pending bets every 20 seconds
  useEffect(() => {
    if (!user) return;

    const settlePendingBets = async () => {
      const pendingBets = betsRef.current.filter(b => b.status === "pending");
      if (pendingBets.length === 0) return;

      // --- Lucky 3 settlement (deterministic, no API needed) ---
      const currentRoundId = getLucky3RoundInfo().roundId;
      const pendingLucky3 = pendingBets.filter(
        b => b.type === "lucky3" && b.roundId !== undefined && b.roundId < currentRoundId
      );
      for (const bet of pendingLucky3) {
        if (settlingRef.current.has(bet.id)) continue;
        settlingRef.current.add(bet.id);
        try {
          const winning = getLucky3WinningNumbers(bet.roundId!);
          const { matched, payout } = calcLucky3Payout(bet.picks ?? [], winning, bet.stake);
          const newStatus: "won" | "lost" = payout > 0 ? "won" : "lost";
          const betRef = doc(db, "users", user.uid, "bets", bet.id);
          await updateDoc(betRef, { status: newStatus, winningNumbers: winning, matchedCount: matched, potentialWin: payout });
          if (newStatus === "won" && payout > 0) {
            const snap = await getDoc(doc(db, "users", user.uid));
            const cur = snap.data()?.balance ?? 0;
            await updateDoc(doc(db, "users", user.uid), { balance: cur + payout });
            await addTransaction("Lucky 3 Win", payout, "Wallet");
          }
        } catch {
          // silent — will retry next cycle
        } finally {
          settlingRef.current.delete(bet.id);
        }
      }

      // --- Sports settlement (non-virtual, non-lucky3) ---
      const pendingSports = pendingBets.filter(b => b.type !== "lucky3" && b.type !== "virtual");
      if (pendingSports.length === 0) return;

      await triggerServerSettlement();

      const allMatchIds = pendingSports.flatMap(b =>
        b.matches.filter(m => m.status === "pending" && m.matchId).map(m => m.matchId!)
      );
      if (allMatchIds.length > 0) {
        await fetchBatchFromSupabase(allMatchIds);
      }

      for (const bet of pendingSports) {
        try {
          await settleBet(bet.id);
        } catch {
          // silent
        }
      }
    };

    settlePendingBets();
    const interval = setInterval(settlePendingBets, 20_000);
    return () => clearInterval(interval);
  }, [user, settleBet]);

  const deleteAccount = async (password: string) => {
    if (!user || !user.email) throw new Error("Not authenticated");
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);
    await deleteUser(user);
  };

  return (
    <AuthContext.Provider value={{
      isLoggedIn: !!user, user, profile, balance: profile?.balance ?? 0,
      bonusBalance: profile?.bonusBalance ?? 0,
      currency: profile?.currency || (profile?.country ? (COUNTRIES.find(c => c.code === profile.country)?.currency ?? "UGX") : "UGX"),
      loading, bets, transactions,
      login, register, logout, resetPassword, changePassword,
      updateProfile: updateProfileFn, updateCountry,
      deposit, withdraw, creditBalance,
      placeBet, placeLucky3Bet, placeSpinWinBet, deleteBet: deleteBetFn, settleBet, cashoutBet, deleteAccount,
    }}>
      {children}
    </AuthContext.Provider>
  );
};
