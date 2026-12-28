import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ExternalLink, Mail, Phone, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { useTheme } from '../../context/ThemeContext';
import {
  Facility,
  FacilityCategory,
  FacilityMapStatus,
  StockStatus,
} from '../../types/medisentinel';
import {
  classifyStockStatus,
  deriveFacilityMapStatus,
  FACILITY_MAP_META,
} from '../../lib/intelligence';
import {
  ALL_DISTRICTS,
  PROVINCE_DISTRICTS,
  RWANDA_BOUNDS,
  RWANDA_CENTER,
  RWANDA_PROVINCES,
} from '../../lib/rwanda';
import { FacilityStatusText, StockStatusText } from '../common/StatusIndicator';

interface LiveMapViewProps {
  onOpenFacilityProfile: (facilityId: string) => void;
  onAskLisa: (prompt?: string, focusEntity?: string) => void;
}

const TILE_URLS = {
  dark: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  light: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
};

const TILE_ATTR = {
  dark: '&copy; OpenStreetMap contributors &copy; CARTO',
  light: '&copy; OpenStreetMap contributors',
};

export const LiveMapView: React.FC<LiveMapViewProps> = ({ onOpenFacilityProfile, onAskLisa }) => {
  const { facilities, inventory } = useMediSentinel();
  const { theme } = useTheme();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);

  const [search, setSearch] = useState('');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<string>('');
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null);

  const inventoryByFacility = useMemo(() => {
    const m = new Map<string, typeof inventory>();
    for (const item of inventory) {
      const arr = m.get(item.facilityId) || [];
      arr.push(item);
      m.set(item.facilityId, arr);
    }
    return m;
  }, [inventory]);

  const enrichedFacilities = useMemo(() => {
    return facilities.map((facility) => {
      const items = inventoryByFacility.get(facility.id) || [];
      const mapStatus = deriveFacilityMapStatus(facility, items);
      return { facility, items, mapStatus };
    });
  }, [facilities, inventoryByFacility]);

  const availableDistricts = useMemo(() => {
    if (provinceFilter && PROVINCE_DISTRICTS[provinceFilter]) {
      return PROVINCE_DISTRICTS[provinceFilter];
    }
    return ALL_DISTRICTS;
  }, [provinceFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedFacilities.filter(({ facility, items, mapStatus }) => {
      if (provinceFilter && facility.province !== provinceFilter) return false;
      if (districtFilter && facility.district !== districtFilter) return false;
      if (categoryFilter && facility.category !== categoryFilter) return false;
      if (availabilityFilter && mapStatus !== availabilityFilter) return false;
      if (q) {
        const hay = `${facility.name} ${facility.code} ${facility.district} ${facility.province} ${items.map((i) => i.medicineName).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [availabilityFilter, categoryFilter, districtFilter, enrichedFacilities, provinceFilter, search]);

  const selectedEntry = useMemo(
    () => enrichedFacilities.find((e) => e.facility.id === selectedFacilityId) || null,
    [enrichedFacilities, selectedFacilityId]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: RWANDA_CENTER,
      zoom: 8,
      minZoom: 7,
      maxZoom: 18,
      zoomControl: true,
    });

    tileLayerRef.current = L.tileLayer(TILE_URLS[theme], {
      attribution: TILE_ATTR[theme],
      maxZoom: 19,
    }).addTo(map);

    map.fitBounds(RWANDA_BOUNDS, { padding: [16, 16] });
    markerLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerLayerRef.current = null;
      tileLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dynamically switch tile layer when theme changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    tileLayerRef.current = L.tileLayer(TILE_URLS[theme], {
      attribution: TILE_ATTR[theme],
      maxZoom: 19,
    }).addTo(map);
  }, [theme]);

  // Re-render markers on filter or data changes
  useEffect(() => {
    const layer = markerLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    filtered.forEach(({ facility, items, mapStatus }) => {
      const meta = FACILITY_MAP_META[mapStatus];
      const isSelected = facility.id === selectedFacilityId;
      const size = isSelected ? 26 : facility.category === FacilityCategory.HOSPITAL ? 22 : 18;

      const icon = L.divIcon({
        className: 'ms-leaflet-icon',
        html: `<div class="ms-marker-pin" style="width:${size}px;height:${size}px;background:${meta.hex};${
          isSelected ? 'box-shadow:0 0 0 5px rgba(34,211,238,0.42);' : ''
        }" title="${facility.name}"></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([facility.latitude, facility.longitude], { icon });
      marker.bindTooltip(
        `<div style="font-size:12px;line-height:1.35"><strong>${facility.name}</strong><br/><span>${facility.district} · ${meta.label} (${items.length} items)</span></div>`,
        { direction: 'top', offset: [0, -10] }
      );
      marker.on('click', () => {
        setSelectedFacilityId(facility.id);
        mapInstanceRef.current?.panTo([facility.latitude, facility.longitude], { animate: true });
      });
      marker.addTo(layer);
    });
  }, [filtered, selectedFacilityId]);

  const resetFilters = () => {
    setSearch('');
    setProvinceFilter('');
    setDistrictFilter('');
    setCategoryFilter('');
    setAvailabilityFilter('');
    mapInstanceRef.current?.fitBounds(RWANDA_BOUNDS, { padding: [16, 16] });
  };

  const statusCounts = useMemo(() => {
    const c: Record<FacilityMapStatus, number> = {
      CRITICAL: 0,
      LOW: 0,
      ADEQUATE: 0,
      EXCESS: 0,
      NO_REPORT: 0,
    };
    enrichedFacilities.forEach((e) => {
      c[e.mapStatus] += 1;
    });
    return c;
  }, [enrichedFacilities]);

  const classifyItem = (item: (typeof inventory)[number]) =>
    classifyStockStatus(item.quantity, item.criticalThreshold, item.minThreshold, item.maxThreshold, item.expiryDate);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
            Geospatial Monitoring
          </p>
          <h1 className="text-2xl font-bold text-[var(--ms-text-primary)] tracking-tight">
            Rwanda Healthcare Resource Map
          </h1>
          <p className="text-xs text-[var(--ms-text-secondary)] mt-0.5">
            Showing <span className="font-mono font-semibold tabular-nums">{filtered.length}</span> of{' '}
            <span className="font-mono font-semibold tabular-nums">{facilities.length}</span> facilities across Rwanda. Click any marker to inspect stock status.
          </p>
        </div>
        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium ms-glass-subtle hover:border-cyan-500/40 text-[var(--ms-text-primary)] rounded-xl self-start sm:self-auto whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Map &amp; Filters
        </button>
      </div>

      {/* Glass Filter Bar */}
      <div className="ms-glass rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--ms-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search facility or medicine..."
            className="ms-input w-full pl-9 pr-3 py-2 text-xs rounded-xl"
          />
        </div>
        <select
          value={provinceFilter}
          onChange={(e) => {
            setProvinceFilter(e.target.value);
            setDistrictFilter('');
          }}
          className="ms-input w-full px-3 py-2 text-xs rounded-xl"
        >
          <option value="">All Provinces</option>
          {RWANDA_PROVINCES.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <select
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          className="ms-input w-full px-3 py-2 text-xs rounded-xl"
        >
          <option value="">All Districts</option>
          {availableDistricts.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="ms-input w-full px-3 py-2 text-xs rounded-xl"
        >
          <option value="">All Facility Types</option>
          {Object.values(FacilityCategory).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={availabilityFilter}
          onChange={(e) => setAvailabilityFilter(e.target.value)}
          className="ms-input w-full px-3 py-2 text-xs rounded-xl"
        >
          <option value="">All Stock Conditions</option>
          {Object.values(FacilityMapStatus).map((st) => (
            <option key={st} value={st}>{FACILITY_MAP_META[st].label}</option>
          ))}
        </select>
      </div>

      {/* Interactive Legend Bar */}
      <div className="flex flex-wrap items-center gap-2 text-xs px-1">
        {(Object.keys(FACILITY_MAP_META) as FacilityMapStatus[]).map((st) => {
          const active = availabilityFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setAvailabilityFilter(active ? '' : st)}
              className={`inline-flex items-center gap-2 py-1 px-2.5 rounded-lg transition-colors border ${
                active
                  ? 'bg-cyan-500/18 border-cyan-500/40 font-semibold text-[var(--ms-text-primary)]'
                  : 'border-transparent text-[var(--ms-text-secondary)] hover:bg-slate-500/10'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-white shadow-sm shrink-0"
                style={{ backgroundColor: FACILITY_MAP_META[st].hex }}
                aria-hidden="true"
              />
              <span>{FACILITY_MAP_META[st].label}</span>
              <span className="font-mono text-[var(--ms-text-muted)] tabular-nums">({statusCounts[st]})</span>
            </button>
          );
        })}
      </div>

      {/* Map + Slide-over Glass Detail Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div
          className={`${
            selectedEntry ? 'lg:col-span-8' : 'lg:col-span-12'
          } ms-glass rounded-2xl overflow-hidden relative min-h-[520px] h-[calc(100vh-300px)]`}
        >
          <div ref={mapContainerRef} className="w-full h-full" />
        </div>

        {selectedEntry && (
          <div className="lg:col-span-4 ms-glass rounded-2xl p-5 flex flex-col max-h-[calc(100vh-300px)] min-h-[520px] overflow-y-auto">
            <FacilityMapPanel
              facility={selectedEntry.facility}
              mapStatus={selectedEntry.mapStatus}
              items={selectedEntry.items}
              classifyItem={classifyItem}
              onClose={() => setSelectedFacilityId(null)}
              onOpenProfile={() => onOpenFacilityProfile(selectedEntry.facility.id)}
              onAskLisa={() =>
                onAskLisa(
                  `Analyze the current medicine stock, shortages, and redistribution opportunities for ${selectedEntry.facility.name} (${selectedEntry.facility.district}).`,
                  selectedEntry.facility.name
                )
              }
            />
          </div>
        )}
      </div>
    </div>
  );
};

interface PanelProps {
  facility: Facility;
  mapStatus: FacilityMapStatus;
  items: ReturnType<typeof useMediSentinel>['inventory'];
  classifyItem: (i: ReturnType<typeof useMediSentinel>['inventory'][number]) => StockStatus;
  onClose: () => void;
  onOpenProfile: () => void;
  onAskLisa: () => void;
}

const FacilityMapPanel: React.FC<PanelProps> = ({
  facility,
  mapStatus,
  items,
  classifyItem,
  onClose,
  onOpenProfile,
  onAskLisa,
}) => {
  const shortages = items.filter((i) => {
    const s = classifyItem(i);
    return s === StockStatus.CRITICAL_SHORTAGE || s === StockStatus.LOW_STOCK || s === StockStatus.EXPIRED;
  });
  const excess = items.filter((i) => classifyItem(i) === StockStatus.EXCESS);
  const adequate = items.filter((i) => classifyItem(i) === StockStatus.ADEQUATE);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--ms-glass-edge)]">
        <div>
          <p className="text-[11px] font-mono text-[var(--ms-text-muted)]">
            {facility.code} {facility.isSimulated ? '· SIMULATED' : ''}
          </p>
          <h2 className="text-base font-bold text-[var(--ms-text-primary)] mt-0.5 leading-snug">
            {facility.name}
          </h2>
          <p className="text-xs text-[var(--ms-text-secondary)] mt-1">
            {facility.category} · {facility.district}, {facility.province}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[var(--ms-text-muted)] hover:text-[var(--ms-text-primary)] p-1 rounded-lg shrink-0"
          aria-label="Close facility panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="py-3.5 border-b border-[var(--ms-glass-edge)] space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[var(--ms-text-muted)]">Reporting Status</span>
          <FacilityStatusText status={mapStatus} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[var(--ms-text-muted)]">Last Inventory Update</span>
          <span className="font-mono text-[var(--ms-text-primary)] tabular-nums">
            {facility.lastReportAt ? new Date(facility.lastReportAt).toLocaleDateString() : 'Never reported'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[var(--ms-text-muted)]">Coordinates</span>
          <span className="font-mono text-[var(--ms-text-primary)] tabular-nums">
            {facility.latitude.toFixed(4)}, {facility.longitude.toFixed(4)}
          </span>
        </div>
        {facility.contactName && (
          <div className="flex items-center justify-between">
            <span className="text-[var(--ms-text-muted)]">Focal Point</span>
            <span className="text-[var(--ms-text-primary)] font-medium">{facility.contactName}</span>
          </div>
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[var(--ms-text-secondary)]">
          {facility.phone && (
            <span className="inline-flex items-center gap-1">
              <Phone className="w-3 h-3" /> {facility.phone}
            </span>
          )}
          {facility.email && (
            <span className="inline-flex items-center gap-1 truncate">
              <Mail className="w-3 h-3" /> {facility.email}
            </span>
          )}
        </div>
      </div>

      <div className="py-4 space-y-4 flex-1">
        <SectionList title={`Shortages & Expired (${shortages.length})`} items={shortages} classifyItem={classifyItem} empty="No critical or low-stock medicines." />
        <SectionList title={`Excess Inventory (${excess.length})`} items={excess} classifyItem={classifyItem} empty="No excess stock reported." />
        <SectionList title={`Available / Adequate (${adequate.length})`} items={adequate} classifyItem={classifyItem} empty="No adequate stock items recorded." />
      </div>

      <div className="pt-3 border-t border-[var(--ms-glass-edge)] mt-auto space-y-2">
        <button
          type="button"
          onClick={onAskLisa}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-800 dark:text-cyan-200 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Ask LISA about this facility
        </button>
        <button
          type="button"
          onClick={onOpenProfile}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1E3B] dark:bg-cyan-600 rounded-xl hover:bg-[#163059] dark:hover:bg-cyan-500 transition-colors"
        >
          Open Complete Facility Profile
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

const SectionList: React.FC<{
  title: string;
  items: ReturnType<typeof useMediSentinel>['inventory'];
  classifyItem: (i: ReturnType<typeof useMediSentinel>['inventory'][number]) => StockStatus;
  empty: string;
}> = ({ title, items, classifyItem, empty }) => (
  <div>
    <h3 className="text-xs font-bold text-[var(--ms-text-primary)] mb-2">{title}</h3>
    {items.length === 0 ? (
      <p className="text-xs text-[var(--ms-text-muted)]">{empty}</p>
    ) : (
      <ul className="divide-y divide-[var(--ms-glass-edge)] border border-[var(--ms-glass-edge)] rounded-xl overflow-hidden">
        {items.map((item) => (
          <li key={item.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-white/20 dark:bg-slate-950/20">
            <div className="min-w-0">
              <p className="font-medium text-[var(--ms-text-primary)] truncate">{item.medicineName}</p>
              <StockStatusText status={classifyItem(item)} />
            </div>
            <span className="font-mono font-semibold text-[var(--ms-text-primary)] tabular-nums shrink-0">
              {item.quantity} {item.unit}
            </span>
          </li>
        ))}
      </ul>
    )}
  </div>
);
