import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertRecord,
  AlertStatus,
  AuditLog,
  BOOTSTRAPPED_ADMIN_EMAIL,
  Facility,
  InventoryRecord,
  InventoryTransaction,
  Medicine,
  RecommendationApproval,
  RecommendationStatus,
  RedistributionRecommendation,
  ReportRecord,
  TransactionType,
  UserProfile,
  UserRole,
} from '../types/medisentinel';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import {
  classifyStockStatus,
  generateRedistributionRecommendations,
  makeSafeId,
  scanForNewAlerts,
} from '../lib/intelligence';
import { buildSimulatedDataset } from '../data/simulatedData';

const DEMO_STORAGE_KEY = 'medisentinel_demo_state_v1';

export type DataMode = 'firestore' | 'sandbox';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

interface DemoSnapshot {
  facilities: Facility[];
  medicines: Medicine[];
  inventory: InventoryRecord[];
  transactions: InventoryTransaction[];
  alerts: AlertRecord[];
  recommendations: RedistributionRecommendation[];
  approvals: RecommendationApproval[];
  reports: ReportRecord[];
  auditLogs: AuditLog[];
  users: UserProfile[];
}

const DEFAULT_DEMO_USERS: UserProfile[] = [
  {
    uid: 'demo-super-admin',
    email: 'admin.demo@medisentinel.rw',
    displayName: 'Dr. Grace Mugabe (Demo)',
    role: UserRole.SUPER_ADMIN,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'demo-national-admin',
    email: 'national.demo@medisentinel.rw',
    displayName: 'Jean Paul Ndayisenga (Demo)',
    role: UserRole.NATIONAL_ADMIN,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'demo-district-admin',
    email: 'musanze.demo@medisentinel.rw',
    displayName: 'Alice Mukandori (Demo)',
    role: UserRole.DISTRICT_ADMIN,
    assignedProvince: 'Northern Province',
    assignedDistrict: 'Musanze',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'demo-facility-mgr',
    email: 'kinigi.demo@medisentinel.rw',
    displayName: 'Patrick Mugisha (Demo)',
    role: UserRole.FACILITY_MANAGER,
    assignedProvince: 'Northern Province',
    assignedDistrict: 'Musanze',
    assignedFacilityId: 'sim-fac-musanze-hc',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'demo-viewer',
    email: 'observer.demo@medisentinel.rw',
    displayName: 'Health Policy Observer (Demo)',
    role: UserRole.VIEWER,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function createInitialDemoSnapshot(): DemoSnapshot {
  const sim = buildSimulatedDataset('demo-super-admin');
  return {
    facilities: sim.facilities,
    medicines: sim.medicines,
    inventory: sim.inventory,
    transactions: sim.transactions,
    alerts: sim.alerts,
    recommendations: sim.recommendations,
    approvals: [],
    reports: [],
    auditLogs: sim.auditLogs,
    users: DEFAULT_DEMO_USERS,
  };
}

function loadDemoSnapshot(): DemoSnapshot {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoSnapshot>;
      if (Array.isArray(parsed.facilities) && Array.isArray(parsed.medicines)) {
        return {
          facilities: parsed.facilities,
          medicines: parsed.medicines,
          inventory: parsed.inventory || [],
          transactions: parsed.transactions || [],
          alerts: parsed.alerts || [],
          recommendations: parsed.recommendations || [],
          approvals: parsed.approvals || [],
          reports: parsed.reports || [],
          auditLogs: parsed.auditLogs || [],
          users: parsed.users?.length ? parsed.users : DEFAULT_DEMO_USERS,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return createInitialDemoSnapshot();
}

function persistDemoSnapshot(snap: DemoSnapshot): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(snap));
  } catch {
    // ignore quota errors
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function formatReadableError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('Quota exceeded')) {
    return 'Firestore daily free-tier quota exceeded. Quota resets at midnight Pacific.';
  }
  try {
    const parsed = JSON.parse(msg);
    if (parsed?.error) return String(parsed.error);
  } catch {
    // raw string
  }
  return msg;
}

interface MediSentinelContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  currentUser: UserProfile | null;
  mode: DataMode | null;
  loadingData: boolean;
  connectionStatus: { ok: boolean; offline: boolean; message: string };
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (tone: ToastMessage['tone'], text: string) => void;

  // Collections
  facilities: Facility[];
  medicines: Medicine[];
  inventory: InventoryRecord[];
  transactions: InventoryTransaction[];
  alerts: AlertRecord[];
  recommendations: RedistributionRecommendation[];
  approvals: RecommendationApproval[];
  reports: ReportRecord[];
  auditLogs: AuditLog[];
  users: UserProfile[];

  hasSimulatedData: boolean;

  // Auth & Session
  signInWithGoogle: () => Promise<void>;
  enterSandboxMode: (role?: UserRole) => void;
  switchSandboxRole: (role: UserRole) => void;
  signOut: () => Promise<void>;
  refreshData: () => Promise<void>;

  // Mutations
  saveFacility: (input: Omit<Facility, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'isSimulated'> & { id?: string }) => Promise<void>;
  deleteFacility: (facilityId: string) => Promise<void>;
  saveMedicine: (input: Omit<Medicine, 'id' | 'createdAt' | 'updatedAt' | 'isSimulated'> & { id?: string }) => Promise<void>;
  addInventoryRecord: (input: {
    facilityId: string;
    medicineId: string;
    quantity: number;
    criticalThreshold: number;
    minThreshold: number;
    maxThreshold: number;
    expiryDate: string;
    batchNumber?: string;
  }) => Promise<void>;
  updateInventoryStock: (input: {
    inventoryId: string;
    mode: 'INCOMING' | 'OUTGOING' | 'ADJUSTMENT';
    amount: number;
    reason: string;
    referenceCode?: string;
    expiryDate?: string;
    batchNumber?: string;
  }) => Promise<void>;
  updateInventoryThresholds: (
    inventoryId: string,
    criticalThreshold: number,
    minThreshold: number,
    maxThreshold: number
  ) => Promise<void>;
  runIntelligenceEngine: () => Promise<{ newRecommendations: number; newAlerts: number }>;
  reviewRecommendation: (recId: string, decision: 'APPROVED' | 'REJECTED', note: string) => Promise<void>;
  completeRecommendation: (recId: string, note: string) => Promise<void>;
  resolveAlert: (alertId: string) => Promise<void>;
  recordReport: (input: Omit<ReportRecord, 'id' | 'generatedBy' | 'generatedByName' | 'createdAt' | 'isSimulated'>) => Promise<void>;
  updateUserRole: (uid: string, role: UserRole, assignedProvince?: string, assignedDistrict?: string, assignedFacilityId?: string) => Promise<void>;
  seedDemoData: () => Promise<void>;
  removeDemoData: () => Promise<void>;
}

const MediSentinelContext = createContext<MediSentinelContextValue | null>(null);

export const MediSentinelProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [mode, setMode] = useState<DataMode | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState({ ok: true, offline: false, message: 'Checking...' });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [recommendations, setRecommendations] = useState<RedistributionRecommendation[]>([]);
  const [approvals, setApprovals] = useState<RecommendationApproval[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);

  const modeRef = useRef<DataMode | null>(null);
  modeRef.current = mode;

  const pushToast = useCallback((tone: ToastMessage['tone'], text: string) => {
    const id = makeSafeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const applyDemoSnapshot = useCallback((snap: DemoSnapshot) => {
    setFacilities(snap.facilities);
    setMedicines(snap.medicines);
    setInventory(snap.inventory);
    setTransactions(snap.transactions);
    setAlerts(snap.alerts);
    setRecommendations(snap.recommendations);
    setApprovals(snap.approvals);
    setReports(snap.reports);
    setAuditLogs(snap.auditLogs);
    setUsers(snap.users);
    persistDemoSnapshot(snap);
  }, []);

  const currentDemoSnapshot = useCallback((): DemoSnapshot => ({
    facilities,
    medicines,
    inventory,
    transactions,
    alerts,
    recommendations,
    approvals,
    reports,
    auditLogs,
    users,
  }), [facilities, medicines, inventory, transactions, alerts, recommendations, approvals, reports, auditLogs, users]);

  const loadFirestoreCollections = useCallback(async (profile: UserProfile) => {
    setLoadingData(true);
    try {
      const fetchCol = async <T,>(name: string, maxRows = 250): Promise<T[]> => {
        try {
          const snap = await getDocs(query(collection(db, name), limit(maxRows)));
          return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) } as T));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, name);
        }
      };

      const isNatAdmin = profile.role === UserRole.SUPER_ADMIN || profile.role === UserRole.NATIONAL_ADMIN;

      const [facs, meds, inv, txs, alts, recs, appr, reps, logs, usrs] = await Promise.all([
        fetchCol<Facility>('facilities', 200),
        fetchCol<Medicine>('medicines', 200),
        fetchCol<InventoryRecord>('inventory', 400),
        fetchCol<InventoryTransaction>('inventoryTransactions', 200),
        fetchCol<AlertRecord>('alerts', 250),
        fetchCol<RedistributionRecommendation>('recommendations', 150),
        fetchCol<RecommendationApproval>('recommendationApprovals', 200),
        fetchCol<ReportRecord>('reports', 100),
        isNatAdmin ? fetchCol<AuditLog>('auditLogs', 200) : Promise.resolve([]),
        isNatAdmin ? fetchCol<UserProfile>('users', 100) : Promise.resolve([profile]),
      ]);

      setFacilities(facs);
      setMedicines(meds);
      setInventory(inv);
      setTransactions(txs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
      setAlerts(alts.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setRecommendations(recs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setApprovals(appr.sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
      setReports(reps.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setAuditLogs(logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
      setUsers(usrs);
    } catch (err) {
      pushToast('error', formatReadableError(err));
    } finally {
      setLoadingData(false);
    }
  }, [pushToast]);

  const ensureUserProfile = useCallback(async (fbUser: FirebaseUser): Promise<UserProfile> => {
    const userRef = doc(db, 'users', fbUser.uid);
    let profile: UserProfile | null = null;
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        profile = snap.data() as UserProfile;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
    }

    if (!profile) {
      const now = new Date().toISOString();
      const isBootstrap = fbUser.emailVerified && fbUser.email === BOOTSTRAPPED_ADMIN_EMAIL;
      const newProfile: UserProfile = {
        uid: fbUser.uid,
        email: fbUser.email || 'user@medisentinel.rw',
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'MediSentinel User',
        role: isBootstrap ? UserRole.SUPER_ADMIN : UserRole.VIEWER,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      try {
        await setDoc(userRef, newProfile);
        profile = newProfile;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${fbUser.uid}`);
      }
    }
    return profile;
  }, []);

  // Boot connection check & auth listener
  useEffect(() => {
    testConnection().then(setConnectionStatus);

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        try {
          const profile = await ensureUserProfile(fbUser);
          setCurrentUser(profile);
          setMode('firestore');
          await loadFirestoreCollections(profile);
        } catch (err) {
          pushToast('error', formatReadableError(err));
        }
      } else if (modeRef.current === 'firestore') {
        setCurrentUser(null);
        setMode(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [ensureUserProfile, loadFirestoreCollections, pushToast]);

  const enterSandboxMode = useCallback(
    (role: UserRole = UserRole.SUPER_ADMIN) => {
      const snap = loadDemoSnapshot();
      const user = snap.users.find((u) => u.role === role) || snap.users[0];
      setCurrentUser(user);
      setMode('sandbox');
      applyDemoSnapshot(snap);
      pushToast('info', `Entered Simulated Demonstration Mode as ${user.role.replace('_', ' ')}.`);
    },
    [applyDemoSnapshot, pushToast]
  );

  const switchSandboxRole = useCallback(
    (role: UserRole) => {
      if (mode !== 'sandbox') return;
      const found = users.find((u) => u.role === role) || DEFAULT_DEMO_USERS.find((u) => u.role === role);
      if (found) {
        setCurrentUser(found);
        pushToast('info', `Switched simulated role to ${found.role.replace('_', ' ')}.`);
      }
    },
    [mode, pushToast, users]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast('success', 'Signed in to MediSentinel via Google Authentication.');
    } catch (err) {
      pushToast('error', formatReadableError(err));
    }
  }, [pushToast]);

  const signOut = useCallback(async () => {
    if (mode === 'firestore' && auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setCurrentUser(null);
    setMode(null);
    setFacilities([]);
    setMedicines([]);
    setInventory([]);
    setTransactions([]);
    setAlerts([]);
    setRecommendations([]);
    setApprovals([]);
    setReports([]);
    setAuditLogs([]);
    pushToast('info', 'Signed out of session.');
  }, [mode, pushToast]);

  const refreshData = useCallback(async () => {
    if (mode === 'firestore' && currentUser) {
      await loadFirestoreCollections(currentUser);
      pushToast('success', 'Synchronized records with Cloud Firestore.');
    } else if (mode === 'sandbox') {
      applyDemoSnapshot(loadDemoSnapshot());
      pushToast('info', 'Reloaded simulated demonstration dataset.');
    }
  }, [applyDemoSnapshot, currentUser, loadFirestoreCollections, mode, pushToast]);

  const appendAudit = useCallback(
    async (action: string, entityType: string, entityId: string, entityName: string, details: string, isSimulated: boolean): Promise<AuditLog | null> => {
      if (!currentUser) return null;
      const log: AuditLog = {
        id: makeSafeId('aud'),
        action,
        entityType,
        entityId,
        entityName,
        details: details.slice(0, 600),
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        timestamp: new Date().toISOString(),
        isSimulated,
      };
      if (mode === 'firestore') {
        const { id, ...body } = log;
        try {
          await setDoc(doc(db, 'auditLogs', id), stripUndefined(body));
          setAuditLogs((prev) => [log, ...prev]);
        } catch (err) {
          console.error('Audit log write failed:', err);
        }
      }
      return log;
    },
    [currentUser, mode]
  );

  // ---------- Facility CRUD ----------
  const saveFacility = useCallback<MediSentinelContextValue['saveFacility']>(
    async (input) => {
      if (!currentUser) throw new Error('Sign in required');
      const now = new Date().toISOString();
      const isEdit = Boolean(input.id);
      const id = input.id || makeSafeId('fac');
      const existing = isEdit ? facilities.find((f) => f.id === id) : undefined;
      const isSimulated = mode === 'sandbox' ? true : existing ? existing.isSimulated : false;

      const record: Facility = {
        id,
        code: input.code.trim().toUpperCase(),
        name: input.name.trim(),
        category: input.category,
        province: input.province,
        district: input.district,
        sector: input.sector.trim(),
        address: input.address?.trim() || undefined,
        latitude: Number(input.latitude),
        longitude: Number(input.longitude),
        phone: input.phone?.trim() || undefined,
        email: input.email?.trim() || undefined,
        contactName: input.contactName?.trim() || undefined,
        status: input.status,
        lastReportAt: existing?.lastReportAt,
        isSimulated,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        createdBy: existing?.createdBy || currentUser.uid,
      };

      if (mode === 'firestore') {
        const { id: docId, ...body } = record;
        try {
          await setDoc(doc(db, 'facilities', docId), stripUndefined(body));
        } catch (err) {
          handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, `facilities/${docId}`);
        }
        setFacilities((prev) => (isEdit ? prev.map((f) => (f.id === id ? record : f)) : [record, ...prev]));
        await appendAudit(
          isEdit ? 'FACILITY_UPDATED' : 'FACILITY_REGISTERED',
          'Facility',
          id,
          record.name,
          `${record.category} in ${record.district}, ${record.province} (${record.code}).`,
          isSimulated
        );
      } else {
        const snap = currentDemoSnapshot();
        const nextFacs = isEdit ? snap.facilities.map((f) => (f.id === id ? record : f)) : [record, ...snap.facilities];
        const audit: AuditLog = {
          id: makeSafeId('aud'),
          action: isEdit ? 'FACILITY_UPDATED' : 'FACILITY_REGISTERED',
          entityType: 'Facility',
          entityId: id,
          entityName: record.name,
          details: `${record.category} in ${record.district}, ${record.province} (${record.code}).`,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorRole: currentUser.role,
          timestamp: now,
          isSimulated: true,
        };
        applyDemoSnapshot({ ...snap, facilities: nextFacs, auditLogs: [audit, ...snap.auditLogs] });
      }
      pushToast('success', isEdit ? `Updated ${record.name}.` : `Registered ${record.name}.`);
    },
    [appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, facilities, mode, pushToast]
  );

  const deleteFacility = useCallback(
    async (facilityId: string) => {
      if (!currentUser) throw new Error('Sign in required');
      const target = facilities.find((f) => f.id === facilityId);
      if (!target) return;

      if (mode === 'firestore') {
        try {
          await deleteDoc(doc(db, 'facilities', facilityId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `facilities/${facilityId}`);
        }
        setFacilities((prev) => prev.filter((f) => f.id !== facilityId));
        await appendAudit('FACILITY_DELETED', 'Facility', facilityId, target.name, `Removed facility ${target.code} (${target.district}).`, target.isSimulated);
      } else {
        const snap = currentDemoSnapshot();
        const audit: AuditLog = {
          id: makeSafeId('aud'),
          action: 'FACILITY_DELETED',
          entityType: 'Facility',
          entityId: facilityId,
          entityName: target.name,
          details: `Removed facility ${target.code} (${target.district}).`,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorRole: currentUser.role,
          timestamp: new Date().toISOString(),
          isSimulated: true,
        };
        applyDemoSnapshot({
          ...snap,
          facilities: snap.facilities.filter((f) => f.id !== facilityId),
          inventory: snap.inventory.filter((i) => i.facilityId !== facilityId),
          alerts: snap.alerts.filter((a) => a.facilityId !== facilityId),
          auditLogs: [audit, ...snap.auditLogs],
        });
      }
      pushToast('success', `Deleted ${target.name}.`);
    },
    [appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, facilities, mode, pushToast]
  );

  // ---------- Medicine CRUD ----------
  const saveMedicine = useCallback<MediSentinelContextValue['saveMedicine']>(
    async (input) => {
      if (!currentUser) throw new Error('Sign in required');
      const now = new Date().toISOString();
      const isEdit = Boolean(input.id);
      const id = input.id || makeSafeId('med');
      const existing = isEdit ? medicines.find((m) => m.id === id) : undefined;
      const isSimulated = mode === 'sandbox' ? true : existing ? existing.isSimulated : false;

      const record: Medicine = {
        id,
        code: input.code.trim().toUpperCase(),
        name: input.name.trim(),
        genericName: input.genericName?.trim() || undefined,
        category: input.category,
        unit: input.unit.trim(),
        defaultCriticalThreshold: Number(input.defaultCriticalThreshold),
        defaultMinThreshold: Number(input.defaultMinThreshold),
        defaultMaxThreshold: Number(input.defaultMaxThreshold),
        isEssential: input.isEssential,
        isSimulated,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      if (mode === 'firestore') {
        const { id: docId, ...body } = record;
        try {
          await setDoc(doc(db, 'medicines', docId), stripUndefined(body));
        } catch (err) {
          handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, `medicines/${docId}`);
        }
        setMedicines((prev) => (isEdit ? prev.map((m) => (m.id === id ? record : m)) : [...prev, record]));
        await appendAudit(
          isEdit ? 'MEDICINE_UPDATED' : 'MEDICINE_ADDED',
          'Medicine',
          id,
          record.name,
          `Code ${record.code} · Default thresholds ${record.defaultCriticalThreshold}/${record.defaultMinThreshold}/${record.defaultMaxThreshold} ${record.unit}.`,
          isSimulated
        );
      } else {
        const snap = currentDemoSnapshot();
        const nextMeds = isEdit ? snap.medicines.map((m) => (m.id === id ? record : m)) : [...snap.medicines, record];
        const audit: AuditLog = {
          id: makeSafeId('aud'),
          action: isEdit ? 'MEDICINE_UPDATED' : 'MEDICINE_ADDED',
          entityType: 'Medicine',
          entityId: id,
          entityName: record.name,
          details: `Code ${record.code} · Default thresholds ${record.defaultCriticalThreshold}/${record.defaultMinThreshold}/${record.defaultMaxThreshold} ${record.unit}.`,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorRole: currentUser.role,
          timestamp: now,
          isSimulated: true,
        };
        applyDemoSnapshot({ ...snap, medicines: nextMeds, auditLogs: [audit, ...snap.auditLogs] });
      }
      pushToast('success', isEdit ? `Updated ${record.name}.` : `Added ${record.name} to catalogue.`);
    },
    [appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, medicines, mode, pushToast]
  );

  // ---------- Inventory CRUD & Movements ----------
  const addInventoryRecord = useCallback<MediSentinelContextValue['addInventoryRecord']>(
    async (input) => {
      if (!currentUser) throw new Error('Sign in required');
      const fac = facilities.find((f) => f.id === input.facilityId);
      const med = medicines.find((m) => m.id === input.medicineId);
      if (!fac || !med) throw new Error('Selected facility or medicine was not found.');

      const now = new Date().toISOString();
      const id = makeSafeId('inv');
      const isSimulated = mode === 'sandbox' ? true : fac.isSimulated;
      const stockStatus = classifyStockStatus(
        input.quantity,
        input.criticalThreshold,
        input.minThreshold,
        input.maxThreshold,
        input.expiryDate
      );

      const record: InventoryRecord = {
        id,
        facilityId: fac.id,
        facilityName: fac.name,
        province: fac.province,
        district: fac.district,
        medicineId: med.id,
        medicineCode: med.code,
        medicineName: med.name,
        category: med.category,
        unit: med.unit,
        quantity: input.quantity,
        criticalThreshold: input.criticalThreshold,
        minThreshold: input.minThreshold,
        maxThreshold: input.maxThreshold,
        expiryDate: input.expiryDate,
        batchNumber: input.batchNumber?.trim() || undefined,
        stockStatus,
        lastUpdatedAt: now,
        updatedBy: currentUser.uid,
        updatedByName: currentUser.displayName,
        isSimulated,
      };

      const tx: InventoryTransaction = {
        id: makeSafeId('tx'),
        inventoryId: id,
        facilityId: fac.id,
        facilityName: fac.name,
        medicineId: med.id,
        medicineCode: med.code,
        medicineName: med.name,
        type: TransactionType.INITIAL,
        previousQuantity: 0,
        delta: input.quantity,
        newQuantity: input.quantity,
        reason: 'Initial inventory record registered',
        referenceCode: input.batchNumber?.trim() || undefined,
        performedBy: currentUser.uid,
        performedByName: currentUser.displayName,
        timestamp: now,
        isSimulated,
      };

      const newAlerts = scanForNewAlerts(facilities, [...inventory, record], recommendations, alerts);

      if (mode === 'firestore') {
        try {
          const batch = writeBatch(db);
          const { id: invId, ...invBody } = record;
          const { id: txId, ...txBody } = tx;
          batch.set(doc(db, 'inventory', invId), stripUndefined(invBody));
          batch.set(doc(db, 'inventoryTransactions', txId), stripUndefined(txBody));
          batch.update(doc(db, 'facilities', fac.id), { lastReportAt: now, updatedAt: now });
          for (const a of newAlerts) {
            const { id: aId, ...aBody } = a;
            batch.set(doc(db, 'alerts', aId), stripUndefined(aBody));
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `inventory/${id}`);
        }
        setInventory((prev) => [record, ...prev]);
        setTransactions((prev) => [tx, ...prev]);
        setFacilities((prev) => prev.map((f) => (f.id === fac.id ? { ...f, lastReportAt: now, updatedAt: now } : f)));
        if (newAlerts.length > 0) setAlerts((prev) => [...newAlerts, ...prev]);
        await appendAudit('INVENTORY_ADDED', 'Inventory', id, `${med.name} @ ${fac.name}`, `Initial quantity: ${input.quantity} ${med.unit} (${stockStatus}).`, isSimulated);
      } else {
        const snap = currentDemoSnapshot();
        const audit: AuditLog = {
          id: makeSafeId('aud'),
          action: 'INVENTORY_ADDED',
          entityType: 'Inventory',
          entityId: id,
          entityName: `${med.name} @ ${fac.name}`,
          details: `Initial quantity: ${input.quantity} ${med.unit} (${stockStatus}).`,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorRole: currentUser.role,
          timestamp: now,
          isSimulated: true,
        };
        applyDemoSnapshot({
          ...snap,
          facilities: snap.facilities.map((f) => (f.id === fac.id ? { ...f, lastReportAt: now, updatedAt: now } : f)),
          inventory: [record, ...snap.inventory],
          transactions: [tx, ...snap.transactions],
          alerts: [...newAlerts, ...snap.alerts],
          auditLogs: [audit, ...snap.auditLogs],
        });
      }
      pushToast('success', `Recorded ${input.quantity} ${med.unit} of ${med.name} at ${fac.name}.`);
    },
    [alerts, appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, facilities, inventory, medicines, mode, pushToast, recommendations]
  );

  const updateInventoryStock = useCallback<MediSentinelContextValue['updateInventoryStock']>(
    async (input) => {
      if (!currentUser) throw new Error('Sign in required');
      const existing = inventory.find((i) => i.id === input.inventoryId);
      if (!existing) throw new Error('Inventory record not found.');

      const previousQuantity = existing.quantity;
      let newQuantity = previousQuantity;
      let txType = TransactionType.ADJUSTMENT;

      if (input.mode === 'INCOMING') {
        newQuantity = previousQuantity + input.amount;
        txType = TransactionType.INCOMING;
      } else if (input.mode === 'OUTGOING') {
        newQuantity = Math.max(0, previousQuantity - input.amount);
        txType = TransactionType.OUTGOING;
      } else {
        newQuantity = Math.max(0, input.amount);
        txType = TransactionType.ADJUSTMENT;
      }

      const delta = newQuantity - previousQuantity;
      const expiryDate = input.expiryDate || existing.expiryDate;
      const batchNumber = input.batchNumber !== undefined ? input.batchNumber.trim() || undefined : existing.batchNumber;
      const now = new Date().toISOString();
      const stockStatus = classifyStockStatus(
        newQuantity,
        existing.criticalThreshold,
        existing.minThreshold,
        existing.maxThreshold,
        expiryDate
      );

      const updated: InventoryRecord = {
        ...existing,
        quantity: newQuantity,
        expiryDate,
        batchNumber,
        stockStatus,
        lastUpdatedAt: now,
        updatedBy: currentUser.uid,
        updatedByName: currentUser.displayName,
      };

      const tx: InventoryTransaction = {
        id: makeSafeId('tx'),
        inventoryId: existing.id,
        facilityId: existing.facilityId,
        facilityName: existing.facilityName,
        medicineId: existing.medicineId,
        medicineCode: existing.medicineCode,
        medicineName: existing.medicineName,
        type: txType,
        previousQuantity,
        delta,
        newQuantity,
        reason: input.reason.trim(),
        referenceCode: input.referenceCode?.trim() || undefined,
        performedBy: currentUser.uid,
        performedByName: currentUser.displayName,
        timestamp: now,
        isSimulated: existing.isSimulated,
      };

      const nextInventory = inventory.map((i) => (i.id === existing.id ? updated : i));
      const newAlerts = scanForNewAlerts(facilities, nextInventory, recommendations, alerts);

      if (mode === 'firestore') {
        try {
          const batch = writeBatch(db);
          batch.update(
            doc(db, 'inventory', existing.id),
            stripUndefined({
              quantity: newQuantity,
              expiryDate,
              batchNumber,
              stockStatus,
              lastUpdatedAt: now,
              updatedBy: currentUser.uid,
              updatedByName: currentUser.displayName,
            })
          );
          const { id: txId, ...txBody } = tx;
          batch.set(doc(db, 'inventoryTransactions', txId), stripUndefined(txBody));
          batch.update(doc(db, 'facilities', existing.facilityId), { lastReportAt: now, updatedAt: now });
          for (const a of newAlerts) {
            const { id: aId, ...aBody } = a;
            batch.set(doc(db, 'alerts', aId), stripUndefined(aBody));
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `inventory/${existing.id}`);
        }
        setInventory(nextInventory);
        setTransactions((prev) => [tx, ...prev]);
        setFacilities((prev) => prev.map((f) => (f.id === existing.facilityId ? { ...f, lastReportAt: now, updatedAt: now } : f)));
        if (newAlerts.length > 0) setAlerts((prev) => [...newAlerts, ...prev]);
        await appendAudit(
          `STOCK_${input.mode}`,
          'Inventory',
          existing.id,
          `${existing.medicineName} @ ${existing.facilityName}`,
          `${previousQuantity} → ${newQuantity} ${existing.unit || 'units'} (${delta >= 0 ? '+' : ''}${delta}). Reason: ${input.reason}`,
          existing.isSimulated
        );
      } else {
        const snap = currentDemoSnapshot();
        const audit: AuditLog = {
          id: makeSafeId('aud'),
          action: `STOCK_${input.mode}`,
          entityType: 'Inventory',
          entityId: existing.id,
          entityName: `${existing.medicineName} @ ${existing.facilityName}`,
          details: `${previousQuantity} → ${newQuantity} ${existing.unit || 'units'} (${delta >= 0 ? '+' : ''}${delta}). Reason: ${input.reason}`,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorRole: currentUser.role,
          timestamp: now,
          isSimulated: true,
        };
        applyDemoSnapshot({
          ...snap,
          facilities: snap.facilities.map((f) => (f.id === existing.facilityId ? { ...f, lastReportAt: now, updatedAt: now } : f)),
          inventory: nextInventory,
          transactions: [tx, ...snap.transactions],
          alerts: [...newAlerts, ...snap.alerts],
          auditLogs: [audit, ...snap.auditLogs],
        });
      }
      pushToast('success', `Stock updated: ${existing.medicineName} is now ${newQuantity} ${existing.unit || 'units'}.`);
    },
    [alerts, appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, facilities, inventory, mode, pushToast, recommendations]
  );

  const updateInventoryThresholds = useCallback(
    async (inventoryId: string, criticalThreshold: number, minThreshold: number, maxThreshold: number) => {
      if (!currentUser) throw new Error('Sign in required');
      const existing = inventory.find((i) => i.id === inventoryId);
      if (!existing) return;
      const now = new Date().toISOString();
      const stockStatus = classifyStockStatus(existing.quantity, criticalThreshold, minThreshold, maxThreshold, existing.expiryDate);
      const updated: InventoryRecord = {
        ...existing,
        criticalThreshold,
        minThreshold,
        maxThreshold,
        stockStatus,
        lastUpdatedAt: now,
        updatedBy: currentUser.uid,
        updatedByName: currentUser.displayName,
      };
      if (mode === 'firestore') {
        try {
          await updateDoc(doc(db, 'inventory', inventoryId), {
            criticalThreshold,
            minThreshold,
            maxThreshold,
            stockStatus,
            lastUpdatedAt: now,
            updatedBy: currentUser.uid,
            updatedByName: currentUser.displayName,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `inventory/${inventoryId}`);
        }
        setInventory((prev) => prev.map((i) => (i.id === inventoryId ? updated : i)));
        await appendAudit('THRESHOLDS_UPDATED', 'Inventory', inventoryId, `${existing.medicineName} @ ${existing.facilityName}`, `Configured thresholds ${criticalThreshold}/${minThreshold}/${maxThreshold}.`, existing.isSimulated);
      } else {
        const snap = currentDemoSnapshot();
        const audit: AuditLog = {
          id: makeSafeId('aud'),
          action: 'THRESHOLDS_UPDATED',
          entityType: 'Inventory',
          entityId: inventoryId,
          entityName: `${existing.medicineName} @ ${existing.facilityName}`,
          details: `Configured thresholds ${criticalThreshold}/${minThreshold}/${maxThreshold}.`,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorRole: currentUser.role,
          timestamp: now,
          isSimulated: true,
        };
        applyDemoSnapshot({
          ...snap,
          inventory: snap.inventory.map((i) => (i.id === inventoryId ? updated : i)),
          auditLogs: [audit, ...snap.auditLogs],
        });
      }
      pushToast('success', 'Thresholds saved and stock status recalculated.');
    },
    [appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, inventory, mode, pushToast]
  );

  // ---------- Intelligence Engine & Alerts ----------
  const runIntelligenceEngine = useCallback(async () => {
    if (!currentUser) throw new Error('Sign in required');
    const newRecs = generateRedistributionRecommendations(facilities, inventory, recommendations, mode === 'sandbox');
    const allRecs = [...newRecs, ...recommendations];
    const newAlerts = scanForNewAlerts(facilities, inventory, allRecs, alerts);

    if (mode === 'firestore') {
      try {
        const batch = writeBatch(db);
        for (const r of newRecs) {
          const { id, ...body } = r;
          batch.set(doc(db, 'recommendations', id), stripUndefined(body));
        }
        for (const a of newAlerts) {
          const { id, ...body } = a;
          batch.set(doc(db, 'alerts', id), stripUndefined(body));
        }
        if (newRecs.length > 0 || newAlerts.length > 0) {
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'recommendations');
      }
      if (newRecs.length > 0) setRecommendations((prev) => [...newRecs, ...prev]);
      if (newAlerts.length > 0) setAlerts((prev) => [...newAlerts, ...prev]);
      await appendAudit(
        'INTELLIGENCE_ANALYSIS_RUN',
        'Intelligence',
        'engine-run',
        'MediSentinel Intelligence Engine',
        `Generated ${newRecs.length} new redistribution recommendations and ${newAlerts.length} new alerts.`,
        newRecs.some((r) => r.isSimulated)
      );
    } else {
      const snap = currentDemoSnapshot();
      const audit: AuditLog = {
        id: makeSafeId('aud'),
        action: 'INTELLIGENCE_ANALYSIS_RUN',
        entityType: 'Intelligence',
        entityId: 'engine-run',
        entityName: 'MediSentinel Intelligence Engine',
        details: `Generated ${newRecs.length} new redistribution recommendations and ${newAlerts.length} new alerts.`,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        timestamp: new Date().toISOString(),
        isSimulated: true,
      };
      applyDemoSnapshot({
        ...snap,
        recommendations: [...newRecs, ...snap.recommendations],
        alerts: [...newAlerts, ...snap.alerts],
        auditLogs: [audit, ...snap.auditLogs],
      });
    }

    pushToast(
      'success',
      newRecs.length === 0 && newAlerts.length === 0
        ? 'Analysis complete — no new redistribution opportunities or alerts found.'
        : `Generated ${newRecs.length} new recommendation${newRecs.length === 1 ? '' : 's'} and ${newAlerts.length} alert${newAlerts.length === 1 ? '' : 's'}.`
    );
    return { newRecommendations: newRecs.length, newAlerts: newAlerts.length };
  }, [alerts, appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, facilities, inventory, mode, pushToast, recommendations]);

  const reviewRecommendation = useCallback(
    async (recId: string, decision: 'APPROVED' | 'REJECTED', note: string) => {
      if (!currentUser) throw new Error('Sign in required');
      const rec = recommendations.find((r) => r.id === recId);
      if (!rec) return;
      const now = new Date().toISOString();
      const status = decision === 'APPROVED' ? RecommendationStatus.APPROVED : RecommendationStatus.REJECTED;
      const updatedRec: RedistributionRecommendation = {
        ...rec,
        status,
        reviewedBy: currentUser.uid,
        reviewedByName: currentUser.displayName,
        reviewedAt: now,
        reviewNote: note.trim() || `${decision === 'APPROVED' ? 'Approved' : 'Rejected'} by ${currentUser.displayName}`,
        updatedAt: now,
      };
      const approval: RecommendationApproval = {
        id: makeSafeId('appr'),
        recommendationId: recId,
        action: decision,
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        note: updatedRec.reviewNote,
        approvedQty: decision === 'APPROVED' ? rec.recommendedQty : 0,
        timestamp: now,
        isSimulated: rec.isSimulated,
      };

      if (mode === 'firestore') {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'recommendations', recId), {
            status,
            reviewedBy: currentUser.uid,
            reviewedByName: currentUser.displayName,
            reviewedAt: now,
            reviewNote: updatedRec.reviewNote,
            updatedAt: now,
          });
          const { id: apprId, ...apprBody } = approval;
          batch.set(doc(db, 'recommendationApprovals', apprId), stripUndefined(apprBody));
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `recommendations/${recId}`);
        }
        setRecommendations((prev) => prev.map((r) => (r.id === recId ? updatedRec : r)));
        setApprovals((prev) => [approval, ...prev]);
        await appendAudit(`RECOMMENDATION_${decision}`, 'Recommendation', recId, `${rec.medicineName}: ${rec.sourceFacilityName} → ${rec.targetFacilityName}`, updatedRec.reviewNote || '', rec.isSimulated);
      } else {
        const snap = currentDemoSnapshot();
        const audit: AuditLog = {
          id: makeSafeId('aud'),
          action: `RECOMMENDATION_${decision}`,
          entityType: 'Recommendation',
          entityId: recId,
          entityName: `${rec.medicineName}: ${rec.sourceFacilityName} → ${rec.targetFacilityName}`,
          details: updatedRec.reviewNote || '',
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorRole: currentUser.role,
          timestamp: now,
          isSimulated: true,
        };
        applyDemoSnapshot({
          ...snap,
          recommendations: snap.recommendations.map((r) => (r.id === recId ? updatedRec : r)),
          approvals: [approval, ...snap.approvals],
          auditLogs: [audit, ...snap.auditLogs],
        });
      }
      pushToast('success', `Recommendation ${decision.toLowerCase()}. No stock has been transferred until marked Completed.`);
    },
    [appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, mode, pushToast, recommendations]
  );

  const completeRecommendation = useCallback(
    async (recId: string, note: string) => {
      if (!currentUser) throw new Error('Sign in required');
      const rec = recommendations.find((r) => r.id === recId);
      if (!rec || rec.status !== RecommendationStatus.APPROVED) return;
      const sourceInv = inventory.find((i) => i.facilityId === rec.sourceFacilityId && i.medicineId === rec.medicineId);
      const targetInv = inventory.find((i) => i.facilityId === rec.targetFacilityId && i.medicineId === rec.medicineId);
      if (!sourceInv || !targetInv) {
        pushToast('error', 'Source or destination inventory record no longer exists.');
        return;
      }
      if (sourceInv.quantity < rec.recommendedQty) {
        pushToast('error', `Insufficient stock remaining at ${sourceInv.facilityName} (${sourceInv.quantity} available).`);
        return;
      }

      const now = new Date().toISOString();
      const newSourceQty = sourceInv.quantity - rec.recommendedQty;
      const newTargetQty = targetInv.quantity + rec.recommendedQty;
      const newSourceStatus = classifyStockStatus(newSourceQty, sourceInv.criticalThreshold, sourceInv.minThreshold, sourceInv.maxThreshold, sourceInv.expiryDate);
      const newTargetStatus = classifyStockStatus(newTargetQty, targetInv.criticalThreshold, targetInv.minThreshold, targetInv.maxThreshold, targetInv.expiryDate);

      const txOut: InventoryTransaction = {
        id: makeSafeId('tx'),
        inventoryId: sourceInv.id,
        facilityId: sourceInv.facilityId,
        facilityName: sourceInv.facilityName,
        medicineId: rec.medicineId,
        medicineCode: rec.medicineCode,
        medicineName: rec.medicineName,
        type: TransactionType.REDISTRIBUTION_OUT,
        previousQuantity: sourceInv.quantity,
        delta: -rec.recommendedQty,
        newQuantity: newSourceQty,
        reason: `Authorized redistribution to ${targetInv.facilityName}. ${note}`.trim().slice(0, 300),
        referenceCode: rec.id,
        performedBy: currentUser.uid,
        performedByName: currentUser.displayName,
        timestamp: now,
        isSimulated: rec.isSimulated,
      };
      const txIn: InventoryTransaction = {
        id: makeSafeId('tx'),
        inventoryId: targetInv.id,
        facilityId: targetInv.facilityId,
        facilityName: targetInv.facilityName,
        medicineId: rec.medicineId,
        medicineCode: rec.medicineCode,
        medicineName: rec.medicineName,
        type: TransactionType.REDISTRIBUTION_IN,
        previousQuantity: targetInv.quantity,
        delta: rec.recommendedQty,
        newQuantity: newTargetQty,
        reason: `Authorized redistribution received from ${sourceInv.facilityName}. ${note}`.trim().slice(0, 300),
        referenceCode: rec.id,
        performedBy: currentUser.uid,
        performedByName: currentUser.displayName,
        timestamp: now,
        isSimulated: rec.isSimulated,
      };
      const approval: RecommendationApproval = {
        id: makeSafeId('appr'),
        recommendationId: recId,
        action: 'COMPLETED',
        actorUid: currentUser.uid,
        actorName: currentUser.displayName,
        actorRole: currentUser.role,
        note: note.trim() || 'Transfer dispatched and receipt confirmed.',
        approvedQty: rec.recommendedQty,
        timestamp: now,
        isSimulated: rec.isSimulated,
      };

      const updatedRec: RedistributionRecommendation = {
        ...rec,
        status: RecommendationStatus.COMPLETED,
        completedAt: now,
        updatedAt: now,
      };
      const updatedSource: InventoryRecord = {
        ...sourceInv,
        quantity: newSourceQty,
        stockStatus: newSourceStatus,
        lastUpdatedAt: now,
        updatedBy: currentUser.uid,
        updatedByName: currentUser.displayName,
      };
      const updatedTarget: InventoryRecord = {
        ...targetInv,
        quantity: newTargetQty,
        stockStatus: newTargetStatus,
        lastUpdatedAt: now,
        updatedBy: currentUser.uid,
        updatedByName: currentUser.displayName,
      };

      if (mode === 'firestore') {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'recommendations', recId), { status: RecommendationStatus.COMPLETED, completedAt: now, updatedAt: now });
          batch.update(doc(db, 'inventory', sourceInv.id), { quantity: newSourceQty, stockStatus: newSourceStatus, lastUpdatedAt: now, updatedBy: currentUser.uid, updatedByName: currentUser.displayName });
          batch.update(doc(db, 'inventory', targetInv.id), { quantity: newTargetQty, stockStatus: newTargetStatus, lastUpdatedAt: now, updatedBy: currentUser.uid, updatedByName: currentUser.displayName });
          const { id: outId, ...outBody } = txOut;
          const { id: inId, ...inBody } = txIn;
          const { id: apId, ...apBody } = approval;
          batch.set(doc(db, 'inventoryTransactions', outId), stripUndefined(outBody));
          batch.set(doc(db, 'inventoryTransactions', inId), stripUndefined(inBody));
          batch.set(doc(db, 'recommendationApprovals', apId), stripUndefined(apBody));
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `recommendations/${recId}`);
        }
        setRecommendations((prev) => prev.map((r) => (r.id === recId ? updatedRec : r)));
        setInventory((prev) => prev.map((i) => (i.id === sourceInv.id ? updatedSource : i.id === targetInv.id ? updatedTarget : i)));
        setTransactions((prev) => [txIn, txOut, ...prev]);
        setApprovals((prev) => [approval, ...prev]);
        await appendAudit('REDISTRIBUTION_COMPLETED', 'Recommendation', recId, `${rec.medicineName} transfer`, `Transferred ${rec.recommendedQty} ${rec.unit || 'units'} from ${rec.sourceFacilityName} to ${rec.targetFacilityName}.`, rec.isSimulated);
      } else {
        const snap = currentDemoSnapshot();
        const audit: AuditLog = {
          id: makeSafeId('aud'),
          action: 'REDISTRIBUTION_COMPLETED',
          entityType: 'Recommendation',
          entityId: recId,
          entityName: `${rec.medicineName} transfer`,
          details: `Transferred ${rec.recommendedQty} ${rec.unit || 'units'} from ${rec.sourceFacilityName} to ${rec.targetFacilityName}.`,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorRole: currentUser.role,
          timestamp: now,
          isSimulated: true,
        };
        applyDemoSnapshot({
          ...snap,
          recommendations: snap.recommendations.map((r) => (r.id === recId ? updatedRec : r)),
          inventory: snap.inventory.map((i) => (i.id === sourceInv.id ? updatedSource : i.id === targetInv.id ? updatedTarget : i)),
          transactions: [txIn, txOut, ...snap.transactions],
          approvals: [approval, ...snap.approvals],
          alerts: snap.alerts.map((a) =>
            a.recommendationId === recId
              ? { ...a, status: AlertStatus.RESOLVED, resolvedBy: currentUser.uid, resolvedByName: currentUser.displayName, resolvedAt: now }
              : a
          ),
          auditLogs: [audit, ...snap.auditLogs],
        });
      }
      pushToast('success', `Completed transfer of ${rec.recommendedQty} ${rec.unit || 'units'} of ${rec.medicineName}.`);
    },
    [appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, inventory, mode, pushToast, recommendations]
  );

  const resolveAlert = useCallback(
    async (alertId: string) => {
      if (!currentUser) throw new Error('Sign in required');
      const now = new Date().toISOString();
      const target = alerts.find((a) => a.id === alertId);
      if (!target) return;

      if (mode === 'firestore') {
        try {
          await updateDoc(doc(db, 'alerts', alertId), {
            status: AlertStatus.RESOLVED,
            resolvedBy: currentUser.uid,
            resolvedByName: currentUser.displayName,
            resolvedAt: now,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `alerts/${alertId}`);
        }
        setAlerts((prev) =>
          prev.map((a) => (a.id === alertId ? { ...a, status: AlertStatus.RESOLVED, resolvedBy: currentUser.uid, resolvedByName: currentUser.displayName, resolvedAt: now } : a))
        );
        await appendAudit('ALERT_RESOLVED', 'Alert', alertId, target.title, `Resolved alert at ${target.facilityName}.`, target.isSimulated);
      } else {
        const snap = currentDemoSnapshot();
        const audit: AuditLog = {
          id: makeSafeId('aud'),
          action: 'ALERT_RESOLVED',
          entityType: 'Alert',
          entityId: alertId,
          entityName: target.title,
          details: `Resolved alert at ${target.facilityName}.`,
          actorUid: currentUser.uid,
          actorName: currentUser.displayName,
          actorRole: currentUser.role,
          timestamp: now,
          isSimulated: true,
        };
        applyDemoSnapshot({
          ...snap,
          alerts: snap.alerts.map((a) =>
            a.id === alertId ? { ...a, status: AlertStatus.RESOLVED, resolvedBy: currentUser.uid, resolvedByName: currentUser.displayName, resolvedAt: now } : a
          ),
          auditLogs: [audit, ...snap.auditLogs],
        });
      }
      pushToast('success', 'Alert marked as resolved.');
    },
    [alerts, appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, mode, pushToast]
  );

  const recordReport = useCallback<MediSentinelContextValue['recordReport']>(
    async (input) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const record: ReportRecord = {
        ...input,
        id: makeSafeId('rpt'),
        generatedBy: currentUser.uid,
        generatedByName: currentUser.displayName,
        createdAt: now,
        isSimulated: facilities.some((f) => f.isSimulated),
      };

      if (mode === 'firestore') {
        const { id, ...body } = record;
        try {
          await setDoc(doc(db, 'reports', id), stripUndefined(body));
          setReports((prev) => [record, ...prev]);
        } catch (err) {
          console.error('Could not persist report metadata:', err);
        }
      } else {
        const snap = currentDemoSnapshot();
        applyDemoSnapshot({ ...snap, reports: [record, ...snap.reports] });
      }
    },
    [applyDemoSnapshot, currentDemoSnapshot, currentUser, facilities, mode]
  );

  const updateUserRole = useCallback<MediSentinelContextValue['updateUserRole']>(
    async (uid, role, assignedProvince, assignedDistrict, assignedFacilityId) => {
      if (!currentUser) return;
      const now = new Date().toISOString();
      const patch = {
        role,
        assignedProvince: assignedProvince || '',
        assignedDistrict: assignedDistrict || '',
        assignedFacilityId: assignedFacilityId || '',
        updatedAt: now,
      };
      if (mode === 'firestore') {
        try {
          await updateDoc(doc(db, 'users', uid), patch);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        }
        setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, ...patch } : u)));
        if (currentUser.uid === uid) setCurrentUser((prev) => (prev ? { ...prev, ...patch } : prev));
        await appendAudit('USER_ROLE_UPDATED', 'User', uid, uid, `Updated role to ${role}${assignedDistrict ? ` (${assignedDistrict})` : ''}.`, false);
      } else {
        const snap = currentDemoSnapshot();
        applyDemoSnapshot({
          ...snap,
          users: snap.users.map((u) => (u.uid === uid ? { ...u, ...patch } : u)),
        });
      }
      pushToast('success', `Updated user role to ${role.replace('_', ' ')}.`);
    },
    [appendAudit, applyDemoSnapshot, currentDemoSnapshot, currentUser, mode, pushToast]
  );

  // Explicit Demo Dataset Seed / Remove
  const seedDemoData = useCallback(async () => {
    if (!currentUser) return;
    const sim = buildSimulatedDataset(currentUser.uid);

    if (mode === 'firestore') {
      setLoadingData(true);
      try {
        // Chunk writes comfortably inside Firestore 500-op batch limit
        const entries: { col: string; id: string; data: Record<string, unknown> }[] = [
          ...sim.facilities.map((d) => ({ col: 'facilities', id: d.id, data: stripUndefined(d as unknown as Record<string, unknown>) })),
          ...sim.medicines.map((d) => ({ col: 'medicines', id: d.id, data: stripUndefined(d as unknown as Record<string, unknown>) })),
          ...sim.inventory.map((d) => ({ col: 'inventory', id: d.id, data: stripUndefined(d as unknown as Record<string, unknown>) })),
          ...sim.transactions.map((d) => ({ col: 'inventoryTransactions', id: d.id, data: stripUndefined(d as unknown as Record<string, unknown>) })),
          ...sim.recommendations.map((d) => ({ col: 'recommendations', id: d.id, data: stripUndefined(d as unknown as Record<string, unknown>) })),
          ...sim.alerts.map((d) => ({ col: 'alerts', id: d.id, data: stripUndefined(d as unknown as Record<string, unknown>) })),
          ...sim.auditLogs.map((d) => ({ col: 'auditLogs', id: d.id, data: stripUndefined(d as unknown as Record<string, unknown>) })),
        ];

        for (let i = 0; i < entries.length; i += 200) {
          const batch = writeBatch(db);
          for (const item of entries.slice(i, i + 200)) {
            const { id: _ignore, ...clean } = item.data;
            batch.set(doc(db, item.col, item.id), clean);
          }
          await batch.commit();
        }
        await loadFirestoreCollections(currentUser);
        pushToast('success', 'Seeded SIMULATED Rwanda demonstration dataset into Cloud Firestore.');
      } catch (err) {
        pushToast('error', formatReadableError(err));
      } finally {
        setLoadingData(false);
      }
    } else {
      applyDemoSnapshot(createInitialDemoSnapshot());
      pushToast('success', 'Reset local SIMULATED demonstration dataset.');
    }
  }, [applyDemoSnapshot, currentUser, loadFirestoreCollections, mode, pushToast]);

  const removeDemoData = useCallback(async () => {
    if (!currentUser) return;
    if (mode === 'firestore') {
      setLoadingData(true);
      try {
        const cols = [
          'facilities',
          'medicines',
          'inventory',
          'inventoryTransactions',
          'recommendations',
          'recommendationApprovals',
          'alerts',
          'reports',
          'auditLogs',
        ];
        for (const colName of cols) {
          const snap = await getDocs(query(collection(db, colName), where('isSimulated', '==', true), limit(250)));
          if (!snap.empty) {
            const batch = writeBatch(db);
            snap.docs.forEach((d) => batch.delete(d.ref));
            await batch.commit();
          }
        }
        await loadFirestoreCollections(currentUser);
        pushToast('success', 'Removed all SIMULATED demonstration records from Cloud Firestore.');
      } catch (err) {
        pushToast('error', formatReadableError(err));
      } finally {
        setLoadingData(false);
      }
    } else {
      const snap = currentDemoSnapshot();
      applyDemoSnapshot({
        ...snap,
        facilities: snap.facilities.filter((f) => !f.isSimulated),
        medicines: snap.medicines.filter((m) => !m.isSimulated),
        inventory: snap.inventory.filter((i) => !i.isSimulated),
        transactions: snap.transactions.filter((t) => !t.isSimulated),
        recommendations: snap.recommendations.filter((r) => !r.isSimulated),
        approvals: snap.approvals.filter((a) => !a.isSimulated),
        alerts: snap.alerts.filter((a) => !a.isSimulated),
        reports: snap.reports.filter((r) => !r.isSimulated),
        auditLogs: snap.auditLogs.filter((l) => !l.isSimulated),
      });
      pushToast('success', 'Cleared all SIMULATED records from local demonstration sandbox.');
    }
  }, [applyDemoSnapshot, currentDemoSnapshot, currentUser, loadFirestoreCollections, mode, pushToast]);

  const hasSimulatedData = useMemo(
    () => facilities.some((f) => f.isSimulated) || inventory.some((i) => i.isSimulated),
    [facilities, inventory]
  );

  const value: MediSentinelContextValue = {
    authReady,
    firebaseUser,
    currentUser,
    mode,
    loadingData,
    connectionStatus,
    toasts,
    dismissToast,
    pushToast,
    facilities,
    medicines,
    inventory,
    transactions,
    alerts,
    recommendations,
    approvals,
    reports,
    auditLogs,
    users,
    hasSimulatedData,
    signInWithGoogle,
    enterSandboxMode,
    switchSandboxRole,
    signOut,
    refreshData,
    saveFacility,
    deleteFacility,
    saveMedicine,
    addInventoryRecord,
    updateInventoryStock,
    updateInventoryThresholds,
    runIntelligenceEngine,
    reviewRecommendation,
    completeRecommendation,
    resolveAlert,
    recordReport,
    updateUserRole,
    seedDemoData,
    removeDemoData,
  };

  return <MediSentinelContext.Provider value={value}>{children}</MediSentinelContext.Provider>;
};

export function useMediSentinel(): MediSentinelContextValue {
  const ctx = useContext(MediSentinelContext);
  if (!ctx) throw new Error('useMediSentinel must be used within MediSentinelProvider');
  return ctx;
}
