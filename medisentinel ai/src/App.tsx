import { useState } from 'react';
import { AppRoute } from './types/medisentinel';
import { ThemeProvider } from './context/ThemeContext';
import { MediSentinelProvider, useMediSentinel } from './context/MediSentinelContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { LoginView } from './components/auth/LoginView';
import { AppShell } from './components/layout/AppShell';
import { HomeView } from './components/home/HomeView';
import { DashboardView } from './components/dashboard/DashboardView';
import { LiveMapView } from './components/map/LiveMapView';
import { FacilitiesView } from './components/facilities/FacilitiesView';
import { InventoryView } from './components/inventory/InventoryView';
import { IntelligenceView } from './components/intelligence/IntelligenceView';
import { LisaWorkspace } from './components/lisa/LisaWorkspace';
import { LisaFloatingDrawer } from './components/lisa/LisaFloatingDrawer';
import { AlertsView } from './components/alerts/AlertsView';
import { ReportsView } from './components/reports/ReportsView';
import { AdministrationView } from './components/admin/AdministrationView';
import { SettingsView } from './components/settings/SettingsView';

const ROUTE_LABELS: Record<AppRoute, string> = {
  home: 'Home',
  dashboard: 'Dashboard',
  map: 'Live Map',
  facilities: 'Facilities',
  inventory: 'Medicine Inventory',
  intelligence: 'Intelligence Engine',
  lisa: 'LISA AI Workspace',
  alerts: 'Alerts',
  reports: 'Reports',
  admin: 'Administration',
  settings: 'Settings',
};

function MediSentinelRouter() {
  const { authReady, currentUser, mode } = useMediSentinel();
  const [route, setRoute] = useState<AppRoute>('home');
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);
  const [inventoryFacilityFilter, setInventoryFacilityFilter] = useState('');

  // LISA AI drawer & workspace handoff state
  const [lisaDrawerOpen, setLisaDrawerOpen] = useState(false);
  const [lisaDrawerPrompt, setLisaDrawerPrompt] = useState<string | null>(null);
  const [lisaFocusEntity, setLisaFocusEntity] = useState<string | null>(null);
  const [lisaWorkspacePrompt, setLisaWorkspacePrompt] = useState<string | null>(null);

  if (!authReady) {
    return (
      <div className="min-h-screen ms-ambient-canvas flex items-center justify-center p-6">
        <div className="ms-glass rounded-2xl px-8 py-6 text-center">
          <div className="w-8 h-8 border-2 border-cyan-500/30 border-t-cyan-400 rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs font-medium text-[var(--ms-text-secondary)]">
            Loading MediSentinel 2.0…
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser || !mode) {
    return <LoginView />;
  }

  const openFacilityProfile = (facilityId: string) => {
    setSelectedFacilityId(facilityId);
    setRoute('facilities');
  };

  const openFacilityInventory = (facilityId: string) => {
    setInventoryFacilityFilter(facilityId);
    setRoute('inventory');
  };

  const handleAskLisaDrawer = (prompt?: string, focusEntity?: string) => {
    if (focusEntity) setLisaFocusEntity(focusEntity);
    if (prompt) setLisaDrawerPrompt(prompt);
    setLisaDrawerOpen(true);
  };

  const handleOpenLisaWorkspace = (prompt?: string, focusEntity?: string) => {
    if (focusEntity) setLisaFocusEntity(focusEntity);
    if (prompt) setLisaWorkspacePrompt(prompt);
    setLisaDrawerOpen(false);
    setRoute('lisa');
  };

  return (
    <AppShell
      activeRoute={route}
      onOpenLisaDrawer={() => setLisaDrawerOpen(true)}
      onNavigate={(next) => {
        if (next !== 'facilities') setSelectedFacilityId(null);
        if (next !== 'inventory') setInventoryFacilityFilter('');
        setRoute(next);
      }}
    >
      {route === 'home' && (
        <HomeView
          onNavigate={setRoute}
          onOpenLisaWithPrompt={(prompt) => handleOpenLisaWorkspace(prompt, 'National Overview')}
        />
      )}
      {route === 'dashboard' && (
        <DashboardView
          onNavigate={setRoute}
          onSelectFacility={openFacilityProfile}
          onAskLisa={handleAskLisaDrawer}
        />
      )}
      {route === 'map' && (
        <LiveMapView
          onOpenFacilityProfile={openFacilityProfile}
          onAskLisa={handleAskLisaDrawer}
        />
      )}
      {route === 'facilities' && (
        <FacilitiesView
          selectedFacilityId={selectedFacilityId}
          onSelectFacility={setSelectedFacilityId}
          onNavigateInventory={openFacilityInventory}
          onAskLisa={handleAskLisaDrawer}
        />
      )}
      {route === 'inventory' && (
        <InventoryView
          initialFacilityFilter={inventoryFacilityFilter}
          onAskLisa={handleAskLisaDrawer}
        />
      )}
      {route === 'intelligence' && (
        <IntelligenceView
          onOpenFacility={openFacilityProfile}
          onAskLisa={handleAskLisaDrawer}
        />
      )}
      {route === 'lisa' && (
        <LisaWorkspace
          onNavigate={setRoute}
          initialPrompt={lisaWorkspacePrompt}
          focusEntity={lisaFocusEntity}
          onClearInitialPrompt={() => setLisaWorkspacePrompt(null)}
        />
      )}
      {route === 'alerts' && (
        <AlertsView onOpenFacility={openFacilityProfile} onAskLisa={handleAskLisaDrawer} />
      )}
      {route === 'reports' && <ReportsView onAskLisa={handleAskLisaDrawer} />}
      {route === 'admin' && <AdministrationView />}
      {route === 'settings' && <SettingsView />}

      {route !== 'lisa' && (
        <LisaFloatingDrawer
          isOpen={lisaDrawerOpen}
          onToggle={setLisaDrawerOpen}
          activeViewLabel={ROUTE_LABELS[route]}
          focusEntity={lisaFocusEntity}
          pendingPrompt={lisaDrawerPrompt}
          onClearPendingPrompt={() => setLisaDrawerPrompt(null)}
          onOpenFullWorkspace={(prompt) => handleOpenLisaWorkspace(prompt)}
        />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <MediSentinelProvider>
          <MediSentinelRouter />
        </MediSentinelProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
