import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase";
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc,
  doc, orderBy, query, serverTimestamp, onSnapshot
} from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Image, Type, Trash2, Pencil, Plus, ChevronLeft,
  Users, Wallet, LayoutDashboard, ArrowDownToLine, ArrowUpFromLine,
  Loader2, ToggleLeft, ToggleRight, Eye
} from "lucide-react";
import { Switch } from "@/components/ui/switch";

const ADMIN_EMAIL = "mainplatform.nexus@gmail.com";

interface CarouselSlide {
  id?: string;
  type: "image" | "promo";
  imageUrl?: string;
  title?: string;
  subtitle?: string;
  description?: string;
  bg?: string;
  active: boolean;
  order: number;
  createdAt?: any;
}

interface AdminUser {
  uid: string;
  email: string;
  fullName?: string;
  phone?: string;
  balance: number;
  bonusBalance?: number;
  createdAt?: any;
}

const BG_OPTIONS = [
  { label: "Orange", value: "from-[hsl(25,80%,30%)] to-[hsl(25,60%,18%)]" },
  { label: "Blue", value: "from-[hsl(220,80%,30%)] to-[hsl(220,60%,18%)]" },
  { label: "Green", value: "from-[hsl(140,80%,20%)] to-[hsl(140,60%,12%)]" },
  { label: "Purple", value: "from-[hsl(270,80%,25%)] to-[hsl(270,60%,15%)]" },
  { label: "Red", value: "from-[hsl(0,80%,30%)] to-[hsl(0,60%,18%)]" },
];

export default function AdminDashboard() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("carousel");

  // Carousel state
  const [slides, setSlides] = useState<CarouselSlide[]>([]);
  const [slidesLoading, setSlidesLoading] = useState(true);
  const [slideDialogOpen, setSlideDialogOpen] = useState(false);
  const [editingSlide, setEditingSlide] = useState<CarouselSlide | null>(null);
  const [slideForm, setSlideForm] = useState<Omit<CarouselSlide, "id" | "createdAt">>({
    type: "image", imageUrl: "", title: "", subtitle: "", description: "",
    bg: BG_OPTIONS[0].value, active: true, order: 0,
  });
  const [savingSlide, setSavingSlide] = useState(false);

  // Users state
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [walletDialog, setWalletDialog] = useState<AdminUser | null>(null);
  const [walletAmount, setWalletAmount] = useState("");
  const [walletAction, setWalletAction] = useState<"add" | "remove">("add");
  const [walletSaving, setWalletSaving] = useState(false);

  // Transactions state
  const [txDialog, setTxDialog] = useState<AdminUser | null>(null);
  const [txList, setTxList] = useState<any[]>([]);
  const [txLoading, setTxLoading] = useState(false);

  // Platform wallet balance from payment API
  const [mainBalance, setMainBalance] = useState<number | null>(null);
  const [mainBalanceLoading, setMainBalanceLoading] = useState(true);

  // Redirect if not admin
  useEffect(() => {
    if (!loading && (!user || user.email !== ADMIN_EMAIL)) {
      navigate("/");
    }
  }, [user, loading, navigate]);

  // Fetch platform wallet balance from payment API
  useEffect(() => {
    if (!user || user.email !== ADMIN_EMAIL) return;
    setMainBalanceLoading(true);
    fetch("https://function-bun-production-ac72.up.railway.app/api/wallet/balance")
      .then(r => r.json())
      .then(data => {
        const bal = data?.balance ?? data?.amount ?? data?.data?.balance ?? null;
        setMainBalance(bal !== null ? Number(bal) : null);
      })
      .catch(() => setMainBalance(null))
      .finally(() => setMainBalanceLoading(false));
  }, [user]);

  // Load carousel slides
  useEffect(() => {
    if (!user || user.email !== ADMIN_EMAIL) return;
    const q = query(collection(db, "carousel_slides"), orderBy("order", "asc"));
    const unsub = onSnapshot(q, (snap) => {
      setSlides(snap.docs.map(d => ({ id: d.id, ...d.data() } as CarouselSlide)));
      setSlidesLoading(false);
    });
    return unsub;
  }, [user]);

  // Load users newest first
  useEffect(() => {
    if (!user || user.email !== ADMIN_EMAIL) return;
    const q = query(collection(db, "users"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      setUsers(snap.docs.map(d => ({ uid: d.id, ...d.data() } as AdminUser)));
      setUsersLoading(false);
    });
    return unsub;
  }, [user]);

  const totalBalance = users.reduce((sum, u) => sum + (u.balance || 0), 0);

  const openAddSlide = () => {
    setEditingSlide(null);
    setSlideForm({ type: "image", imageUrl: "", title: "", subtitle: "", description: "", bg: BG_OPTIONS[0].value, active: true, order: slides.length });
    setSlideDialogOpen(true);
  };

  const openEditSlide = (slide: CarouselSlide) => {
    setEditingSlide(slide);
    setSlideForm({
      type: slide.type, imageUrl: slide.imageUrl || "", title: slide.title || "",
      subtitle: slide.subtitle || "", description: slide.description || "",
      bg: slide.bg || BG_OPTIONS[0].value, active: slide.active, order: slide.order,
    });
    setSlideDialogOpen(true);
  };

  const handleSaveSlide = async () => {
    setSavingSlide(true);
    try {
      if (editingSlide?.id) {
        await updateDoc(doc(db, "carousel_slides", editingSlide.id), { ...slideForm });
        toast.success("Slide updated");
      } else {
        await addDoc(collection(db, "carousel_slides"), { ...slideForm, createdAt: serverTimestamp() });
        toast.success("Slide added");
      }
      setSlideDialogOpen(false);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSavingSlide(false);
    }
  };

  const handleDeleteSlide = async (id: string) => {
    if (!confirm("Delete this slide?")) return;
    try {
      await deleteDoc(doc(db, "carousel_slides", id));
      toast.success("Slide deleted");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const handleToggleActive = async (slide: CarouselSlide) => {
    if (!slide.id) return;
    await updateDoc(doc(db, "carousel_slides", slide.id), { active: !slide.active });
  };

  const openTxDialog = async (u: AdminUser) => {
    setTxDialog(u);
    setTxList([]);
    setTxLoading(true);
    try {
      const q = query(collection(db, "users", u.uid, "transactions"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      setTxList(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch {
      setTxList([]);
    } finally {
      setTxLoading(false);
    }
  };

  const handleWalletAction = async () => {
    if (!walletDialog) return;
    const amt = Number(walletAmount);
    if (!amt || amt <= 0) { toast.error("Enter a valid amount"); return; }
    setWalletSaving(true);
    try {
      const userRef = doc(db, "users", walletDialog.uid);
      const cur = walletDialog.balance || 0;
      const newBalance = walletAction === "add" ? cur + amt : Math.max(0, cur - amt);
      await updateDoc(userRef, { balance: newBalance });
      // Log transaction
      await addDoc(collection(db, "users", walletDialog.uid, "transactions"), {
        type: walletAction === "add" ? "Admin Credit" : "Admin Debit",
        amount: walletAction === "add" ? amt : -amt,
        method: "Admin",
        status: "Completed",
        date: new Date().toISOString().slice(0, 16).replace("T", " "),
        createdAt: serverTimestamp(),
      });
      toast.success(`UGX ${amt.toLocaleString()} ${walletAction === "add" ? "added" : "removed"}`);
      setWalletDialog(null);
      setWalletAmount("");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setWalletSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="animate-spin text-muted-foreground" size={32} />
      </div>
    );
  }

  if (!user || user.email !== ADMIN_EMAIL) return null;

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-card border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate("/")} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft size={16} />
        </button>
        <LayoutDashboard size={18} className="text-primary" />
        <span className="font-bold text-foreground text-sm">Admin Dashboard</span>
        <span className="ml-auto text-[10px] text-muted-foreground bg-primary/10 px-2 py-0.5 rounded-full">{user.email}</span>
      </div>

      <div className="max-w-5xl mx-auto px-3 py-4">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <div className="bg-card border border-border rounded-xl p-3 md:p-4">
            <p className="text-[10px] text-muted-foreground">Total Users</p>
            <p className="text-xl font-bold text-foreground">{users.length}</p>
          </div>
          <div className="bg-primary/10 border border-primary/30 rounded-xl p-3 md:p-4">
            <p className="text-[10px] text-primary font-semibold uppercase tracking-wide">Main Balance</p>
            {mainBalanceLoading ? (
              <Loader2 size={16} className="animate-spin text-primary mt-1" />
            ) : mainBalance !== null ? (
              <p className="text-xl font-bold text-primary">UGX {mainBalance.toLocaleString()}</p>
            ) : (
              <p className="text-sm text-muted-foreground mt-1">Unavailable</p>
            )}
          </div>
          <div className="bg-card border border-border rounded-xl p-3 md:p-4">
            <p className="text-[10px] text-muted-foreground">Users Total Balance</p>
            <p className="text-xl font-bold text-accent">UGX {totalBalance.toLocaleString()}</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-3 md:p-4">
            <p className="text-[10px] text-muted-foreground">Carousel Slides</p>
            <p className="text-xl font-bold text-foreground">{slides.length}</p>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="w-full bg-secondary rounded-lg p-1 h-auto mb-4">
            <TabsTrigger value="carousel" className="flex-1 gap-1.5 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-md">
              <Image size={13} /> Carousel
            </TabsTrigger>
            <TabsTrigger value="users" className="flex-1 gap-1.5 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-md">
              <Users size={13} /> Users
            </TabsTrigger>
          </TabsList>

          {/* CAROUSEL TAB */}
          <TabsContent value="carousel">
            <div className="flex justify-between items-center mb-3">
              <p className="text-sm font-semibold text-foreground">Carousel Slides</p>
              <Button size="sm" onClick={openAddSlide} className="gap-1.5 text-xs h-8">
                <Plus size={13} /> Add Slide
              </Button>
            </div>

            {slidesLoading ? (
              <div className="flex items-center justify-center py-10"><Loader2 className="animate-spin text-muted-foreground" size={24} /></div>
            ) : slides.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground text-sm">No slides yet. Add your first slide.</div>
            ) : (
              <div className="space-y-2">
                {slides.map((slide) => (
                  <div key={slide.id} className="bg-card border border-border rounded-xl p-3 flex items-center gap-3">
                    {/* Preview */}
                    <div className="w-16 h-10 rounded overflow-hidden flex-shrink-0">
                      {slide.type === "image" && slide.imageUrl ? (
                        <img src={slide.imageUrl} alt="" className="w-full h-full object-cover" onError={e => { (e.target as any).src = ""; }} />
                      ) : (
                        <div className={`w-full h-full bg-gradient-to-r ${slide.bg || BG_OPTIONS[0].value} flex items-center justify-center`}>
                          <Type size={12} className="text-white opacity-70" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {slide.type === "image" ? (slide.imageUrl || "Image slide") : (slide.title || "Promo slide")}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {slide.type === "image" ? "Image" : `${slide.subtitle || ""}`} · Order {slide.order}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => handleToggleActive(slide)} title={slide.active ? "Active" : "Inactive"}>
                        {slide.active
                          ? <ToggleRight size={20} className="text-[hsl(var(--success))]" />
                          : <ToggleLeft size={20} className="text-muted-foreground" />}
                      </button>
                      <button onClick={() => openEditSlide(slide)} className="text-muted-foreground hover:text-foreground">
                        <Pencil size={14} />
                      </button>
                      <button onClick={() => handleDeleteSlide(slide.id!)} className="text-destructive hover:text-destructive/80">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* USERS TAB */}
          <TabsContent value="users">
            <div className="flex justify-between items-center mb-3">
              <p className="text-sm font-semibold text-foreground">All Users <span className="text-muted-foreground text-xs">(newest first)</span></p>
              <p className="text-xs text-muted-foreground">Total: <span className="font-bold text-accent">UGX {totalBalance.toLocaleString()}</span></p>
            </div>

            {usersLoading ? (
              <div className="flex items-center justify-center py-10"><Loader2 className="animate-spin text-muted-foreground" size={24} /></div>
            ) : users.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground text-sm">No users yet.</div>
            ) : (
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 text-[9px] md:text-[10px] font-semibold text-muted-foreground bg-muted/50 px-3 py-2">
                  <span>User</span>
                  <span>Balance</span>
                  <span className="hidden sm:block">Joined</span>
                  <span>Actions</span>
                </div>
                {users.map((u) => (
                  <div key={u.uid} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 items-center px-3 py-2.5 border-t border-border text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate text-[11px]">{u.fullName || "—"}</p>
                      <p className="text-[9px] text-muted-foreground truncate">{u.email}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-foreground text-[11px]">UGX {(u.balance || 0).toLocaleString()}</p>
                    </div>
                    <span className="hidden sm:block text-[9px] text-muted-foreground">
                      {u.createdAt?.toDate ? u.createdAt.toDate().toLocaleDateString() : "—"}
                    </span>
                    <div className="flex gap-1">
                      <button
                        onClick={() => openTxDialog(u)}
                        className="w-6 h-6 flex items-center justify-center rounded bg-muted text-muted-foreground hover:text-foreground"
                        title="View transactions"
                      >
                        <Eye size={11} />
                      </button>
                      <button
                        onClick={() => { setWalletDialog(u); setWalletAction("add"); setWalletAmount(""); }}
                        className="w-6 h-6 flex items-center justify-center rounded bg-[hsl(var(--success))]/15 text-[hsl(var(--success))] hover:bg-[hsl(var(--success))]/30"
                        title="Add money"
                      >
                        <ArrowDownToLine size={11} />
                      </button>
                      <button
                        onClick={() => { setWalletDialog(u); setWalletAction("remove"); setWalletAmount(""); }}
                        className="w-6 h-6 flex items-center justify-center rounded bg-destructive/15 text-destructive hover:bg-destructive/30"
                        title="Remove money"
                      >
                        <ArrowUpFromLine size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Slide Add/Edit Dialog */}
      <Dialog open={slideDialogOpen} onOpenChange={setSlideDialogOpen}>
        <DialogContent className="bg-card max-w-sm max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-foreground text-sm">{editingSlide ? "Edit Slide" : "Add Slide"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs text-muted-foreground">Slide Type</Label>
              <div className="flex gap-2 mt-1">
                {(["image", "promo"] as const).map(t => (
                  <Button
                    key={t}
                    size="sm"
                    variant={slideForm.type === t ? "default" : "outline"}
                    className="text-xs flex-1 h-8"
                    onClick={() => setSlideForm(f => ({ ...f, type: t }))}
                  >
                    {t === "image" ? <><Image size={12} className="mr-1" /> Image URL</> : <><Type size={12} className="mr-1" /> Promo Text</>}
                  </Button>
                ))}
              </div>
            </div>

            {slideForm.type === "image" ? (
              <div>
                <Label className="text-xs text-muted-foreground">Image URL</Label>
                <Input
                  value={slideForm.imageUrl}
                  onChange={e => setSlideForm(f => ({ ...f, imageUrl: e.target.value }))}
                  placeholder="https://example.com/image.jpg"
                  className="mt-1 text-xs"
                />
                {slideForm.imageUrl && (
                  <img src={slideForm.imageUrl} alt="" className="mt-2 w-full h-24 object-cover rounded" onError={() => {}} />
                )}
              </div>
            ) : (
              <>
                <div>
                  <Label className="text-xs text-muted-foreground">Title</Label>
                  <Input value={slideForm.title} onChange={e => setSlideForm(f => ({ ...f, title: e.target.value }))} placeholder="ACCUMULATOR OF THE DAY" className="mt-1 text-xs" />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Subtitle (badge)</Label>
                  <Input value={slideForm.subtitle} onChange={e => setSlideForm(f => ({ ...f, subtitle: e.target.value }))} placeholder="10% BONUS" className="mt-1 text-xs" />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Description (small text)</Label>
                  <Input value={slideForm.description} onChange={e => setSlideForm(f => ({ ...f, description: e.target.value }))} placeholder="On express bets" className="mt-1 text-xs" />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Background</Label>
                  <div className="flex gap-1.5 mt-1 flex-wrap">
                    {BG_OPTIONS.map(bg => (
                      <button
                        key={bg.value}
                        onClick={() => setSlideForm(f => ({ ...f, bg: bg.value }))}
                        className={`w-8 h-8 rounded bg-gradient-to-br ${bg.value} border-2 ${slideForm.bg === bg.value ? "border-primary" : "border-transparent"}`}
                        title={bg.label}
                      />
                    ))}
                  </div>
                </div>
                {/* Preview */}
                <div className={`h-16 rounded bg-gradient-to-r ${slideForm.bg} flex flex-col items-center justify-center text-center`}>
                  <p className="text-[8px] text-white/80 uppercase tracking-widest">{slideForm.description}</p>
                  <p className="text-sm font-black text-white">{slideForm.title}</p>
                  {slideForm.subtitle && <span className="text-[10px] font-black bg-accent text-accent-foreground px-2 py-0.5 rounded mt-0.5">{slideForm.subtitle}</span>}
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-muted-foreground">Order (lower = first)</Label>
                <Input type="number" value={slideForm.order} onChange={e => setSlideForm(f => ({ ...f, order: Number(e.target.value) }))} className="mt-1 text-xs" />
              </div>
              <div className="flex flex-col justify-end pb-0.5">
                <Label className="text-xs text-muted-foreground mb-1">Active</Label>
                <Switch checked={slideForm.active} onCheckedChange={v => setSlideForm(f => ({ ...f, active: v }))} />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1 h-8 text-xs" onClick={() => setSlideDialogOpen(false)}>Cancel</Button>
              <Button className="flex-1 h-8 text-xs" onClick={handleSaveSlide} disabled={savingSlide}>
                {savingSlide ? <Loader2 size={13} className="animate-spin mr-1" /> : null}
                {editingSlide ? "Update" : "Save"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Transactions Dialog */}
      <Dialog open={!!txDialog} onOpenChange={(o) => { if (!o) setTxDialog(null); }}>
        <DialogContent className="bg-card max-w-md max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-foreground text-sm">
              Transactions — {txDialog?.fullName || txDialog?.email}
            </DialogTitle>
          </DialogHeader>
          {txDialog && (
            <div className="flex-1 overflow-y-auto space-y-1 mt-2">
              <div className="bg-muted/40 rounded-lg px-3 py-2 mb-3">
                <p className="text-[10px] text-muted-foreground">Main Balance</p>
                <p className="text-base font-bold text-foreground">UGX {(txDialog.balance || 0).toLocaleString()}</p>
              </div>
              {txLoading ? (
                <div className="flex justify-center py-8"><Loader2 className="animate-spin text-muted-foreground" size={20} /></div>
              ) : txList.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">No transactions found</p>
              ) : (
                txList.map(tx => (
                  <div key={tx.id} className="flex justify-between items-center px-3 py-2 rounded-lg bg-muted/30 text-xs">
                    <div>
                      <p className="font-semibold text-foreground">{tx.type}</p>
                      <p className="text-[9px] text-muted-foreground">{tx.date || "—"} · {tx.method || "—"}</p>
                    </div>
                    <div className="text-right">
                      <p className={`font-bold ${tx.amount > 0 ? "text-[hsl(var(--success))]" : "text-destructive"}`}>
                        {tx.amount > 0 ? "+" : ""}{(tx.amount || 0).toLocaleString()} UGX
                      </p>
                      <p className="text-[9px] text-muted-foreground">{tx.status || "—"}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Wallet Dialog */}
      <Dialog open={!!walletDialog} onOpenChange={(o) => { if (!o) { setWalletDialog(null); setWalletAmount(""); } }}>
        <DialogContent className="bg-card max-w-xs">
          <DialogHeader>
            <DialogTitle className="text-foreground text-sm">
              {walletAction === "add" ? "Add Money" : "Remove Money"}
            </DialogTitle>
          </DialogHeader>
          {walletDialog && (
            <div className="space-y-3">
              <div className="bg-muted/50 rounded-lg p-2.5">
                <p className="text-xs font-semibold text-foreground">{walletDialog.fullName || "User"}</p>
                <p className="text-[10px] text-muted-foreground">{walletDialog.email}</p>
                <p className="text-xs mt-1">Balance: <span className="font-bold text-foreground">UGX {(walletDialog.balance || 0).toLocaleString()}</span></p>
              </div>
              <div className="flex gap-2">
                {["add", "remove"].map(a => (
                  <Button
                    key={a}
                    size="sm"
                    variant={walletAction === a ? "default" : "outline"}
                    className="flex-1 text-xs h-8"
                    onClick={() => setWalletAction(a as "add" | "remove")}
                  >
                    {a === "add" ? <><ArrowDownToLine size={11} className="mr-1" /> Add</> : <><ArrowUpFromLine size={11} className="mr-1" /> Remove</>}
                  </Button>
                ))}
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Amount (UGX)</Label>
                <Input
                  type="number"
                  value={walletAmount}
                  onChange={e => setWalletAmount(e.target.value)}
                  placeholder="Enter amount"
                  className="mt-1"
                />
                <div className="flex gap-1 mt-1.5 flex-wrap">
                  {[1000, 5000, 10000, 50000, 100000].map(a => (
                    <Button key={a} size="sm" variant="outline" className="text-[9px] px-1.5 h-6" onClick={() => setWalletAmount(String(a))}>
                      {a.toLocaleString()}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 h-8 text-xs" onClick={() => setWalletDialog(null)}>Cancel</Button>
                <Button
                  className={`flex-1 h-8 text-xs ${walletAction === "remove" ? "bg-destructive hover:bg-destructive/90 text-destructive-foreground" : ""}`}
                  onClick={handleWalletAction}
                  disabled={walletSaving}
                >
                  {walletSaving ? <Loader2 size={12} className="animate-spin mr-1" /> : null}
                  Confirm
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
