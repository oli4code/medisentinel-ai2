import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  Building2,
  Compass,
  HeartPulse,
  PackageCheck,
  Repeat,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { useTheme } from '../../context/ThemeContext';
import { AppRoute, FacilityMapStatus, StockStatus } from '../../types/medisentinel';
import {
  classifyStockStatus,
  daysSinceDate,
  deriveFacilityMapStatus,
  REPORT_OVERDUE_DAYS,
} from '../../lib/intelligence';
import { RwandaHeroScene } from './RwandaHeroScene';

import visionHeroImg from '../../assets/images/rwanda_health_vision_hero_1798467836031.jpg';
import doctorsTeamImg from '../../assets/images/rwanda_doctors_team_1798467836303.jpg';
import pharmacyModernImg from '../../assets/images/pharmacy_inventory_modern_1798467836990.jpg';
import communityCareImg from '../../assets/images/community_health_care_1798467837530.jpg';
import medicalLogisticsImg from '../../assets/images/medical_logistics_hills_1798467838782.jpg';
import heartGlassImg from '../../assets/images/medical_heart_care_glass_1798467838559.jpg';

interface HomeViewProps {
  onNavigate: (route: AppRoute) => void;
  onOpenLisaWithPrompt: (prompt?: string) => void;
}

const CAPABILITIES = [
  {
    icon: Building2,
    title: 'Healthcare Facility Monitoring',
    desc: 'Centralized registry covering referral hospitals, district hospitals, health centres, clinics, and pharmacies across all 30 Rwanda districts.',
    accent: 'from-cyan-500/25 to-blue-500/20 text-cyan-700 dark:text-cyan-200 border-cyan-400/35',
    bar: 'from-cyan-400 to-blue-500',
  },
  {
    icon: PackageCheck,
    title: 'Medicine Inventory Intelligence',
    desc: 'Real-time visibility into batch quantities, configurable critical/minimum/maximum thresholds, and expiry dates with full audit trails.',
    accent: 'from-blue-500/25 to-indigo-500/20 text-blue-700 dark:text-blue-200 border-blue-400/35',
    bar: 'from-blue-400 to-indigo-500',
  },
  {
    icon: AlertTriangle,
    title: 'Shortage Detection',
    desc: 'Automated classification triggers immediate operational alerts before essential medicines reach stock-out or expiration.',
    accent: 'from-rose-500/25 to-pink-500/20 text-rose-700 dark:text-rose-200 border-rose-400/35',
    bar: 'from-rose-400 to-pink-500',
  },
  {
    icon: Activity,
    title: 'Excess Stock Identification',
    desc: 'Flags surplus inventory above operational reserve thresholds so resources never expire unused in one district while needed elsewhere.',
    accent: 'from-violet-500/25 to-purple-500/20 text-violet-700 dark:text-violet-200 border-violet-400/35',
    bar: 'from-violet-400 to-purple-500',
  },
  {
    icon: Repeat,
    title: 'Intelligent Redistribution',
    desc: 'Distance-aware matching proposes safe transfers with human approval gates, preserving donor reserves and excluding expired lots.',
    accent: 'from-emerald-500/25 to-teal-500/20 text-emerald-700 dark:text-emerald-200 border-emerald-400/35',
    bar: 'from-emerald-400 to-teal-500',
  },
  {
    icon: BarChart3,
    title: 'National Healthcare Analytics',
    desc: 'Database-connected dashboards, district performance reports, PDF/CSV exports, and LISA Gemini AI executive briefings.',
    accent: 'from-amber-500/25 to-orange-500/20 text-amber-700 dark:text-amber-200 border-amber-400/35',
    bar: 'from-amber-400 to-orange-500',
  },
];

const GALLERY_STORIES: {
  image: string;
  alt: string;
  category: string;
  title: string;
  caption: string;
  route: AppRoute;
  actionLabel: string;
  span: string;
  fallbackGrad: string;
}[] = [
  {
    image: doctorsTeamImg,
    alt: 'Three Rwandan physicians collaborating over a digital tablet inside a modern glass hospital corridor',
    category: 'Clinical Leadership',
    title: 'Empowered Healthcare Teams',
    caption:
      'Equipping national directors, district pharmacists, and hospital clinicians with one shared source of truth for faster decisions.',
    route: 'facilities',
    actionLabel: 'Browse Facilities',
    span: 'lg:col-span-6',
    fallbackGrad: 'from-cyan-900 to-blue-950',
  },
  {
    image: pharmacyModernImg,
    alt: 'Clean modern hospital pharmacy illuminated by soft prismatic light through frosted windows',
    category: 'Supply Chain Precision',
    title: 'Smart Pharmacy Inventory',
    caption:
      'Monitoring essential medicine quantities, cold-chain reserves, batch numbers, and expiry dates with automated status thresholds.',
    route: 'inventory',
    actionLabel: 'View Inventory',
    span: 'lg:col-span-6',
    fallbackGrad: 'from-violet-900 to-indigo-950',
  },
  {
    image: communityCareImg,
    alt: 'Compassionate Rwandan doctor consulting with a smiling mother and baby inside a sunlit community health centre',
    category: 'Human Impact',
    title: 'Protecting Every Community',
    caption:
      'Behind every inventory metric is a mother, child, and family counting on uninterrupted essential medicines at their local health centre.',
    route: 'alerts',
    actionLabel: 'Review Alerts',
    span: 'lg:col-span-5',
    fallbackGrad: 'from-emerald-900 to-teal-950',
  },
  {
    image: medicalLogisticsImg,
    alt: 'Clean refrigerated medical supply vehicle traveling through misty emerald hills of Rwanda at sunrise',
    category: 'Intelligent Logistics',
    title: 'Closing Shortages Across Every Hill',
    caption:
      'Distance-aware transfer recommendations move surplus stock from excess sites to facilities in urgent need—always with human approval.',
    route: 'intelligence',
    actionLabel: 'Explore Redistribution',
    span: 'lg:col-span-7',
    fallbackGrad: 'from-amber-900 to-rose-950',
  },
];

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate, onOpenLisaWithPrompt }) => {
  const { facilities, inventory, alerts, recommendations, hasSimulatedData } = useMediSentinel();
  const { theme } = useTheme();

  const invByFac = useMemo(() => {
    const map = new Map<string, typeof inventory>();
    for (const item of inventory) {
      const list = map.get(item.facilityId) || [];
      list.push(item);
      map.set(item.facilityId, list);
    }
    return map;
  }, [inventory]);

  const heroFacilities = useMemo(
    () =>
      facilities.map((facility) => ({
        facility,
        status: deriveFacilityMapStatus(facility, invByFac.get(facility.id) || []),
      })),
    [facilities, invByFac]
  );

  const metrics = useMemo(() => {
    let reporting = 0;
    let critical = 0;
    let excess = 0;
    for (const hf of heroFacilities) {
      const fInv = invByFac.get(hf.facility.id) || [];
      if (
        hf.facility.lastReportAt &&
        daysSinceDate(hf.facility.lastReportAt) <= REPORT_OVERDUE_DAYS &&
        fInv.length > 0
      ) {
        reporting += 1;
      }
      if (hf.status === FacilityMapStatus.CRITICAL) critical += 1;
      if (hf.status === FacilityMapStatus.EXCESS) excess += 1;
    }
    const openAlerts = alerts.filter((a) => a.status === 'OPEN').length;
    const pendingRecs = recommendations.filter((r) => r.status === 'PENDING').length;
    return { total: facilities.length, reporting, critical, excess, openAlerts, pendingRecs };
  }, [alerts, facilities.length, heroFacilities, invByFac, recommendations]);

  const previewChartData = useMemo(() => {
    const counts = { Critical: 0, Low: 0, Adequate: 0, Excess: 0, Expired: 0 };
    for (const i of inventory) {
      const st = classifyStockStatus(
        i.quantity,
        i.criticalThreshold,
        i.minThreshold,
        i.maxThreshold,
        i.expiryDate
      );
      if (st === StockStatus.CRITICAL_SHORTAGE) counts.Critical += 1;
      else if (st === StockStatus.LOW_STOCK) counts.Low += 1;
      else if (st === StockStatus.EXCESS) counts.Excess += 1;
      else if (st === StockStatus.EXPIRED) counts.Expired += 1;
      else counts.Adequate += 1;
    }
    return [
      { name: 'Critical', value: counts.Critical, fill: '#F43F5E' },
      { name: 'Low', value: counts.Low, fill: '#F59E0B' },
      { name: 'Adequate', value: counts.Adequate, fill: '#10B981' },
      { name: 'Excess', value: counts.Excess, fill: '#06B6D4' },
      { name: 'Expired', value: counts.Expired, fill: '#8B5CF6' },
    ];
  }, [inventory]);

  const chartTick = theme === 'dark' ? '#E2E8F0' : '#334155';
  const chartGrid = theme === 'dark' ? 'rgba(196,214,255,0.16)' : 'rgba(15,23,42,0.1)';

  return (
    <div className="space-y-10 pb-10">
      {/* A. Cinematic Rainbow Vision Hero Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="xl:col-span-5 relative rounded-3xl overflow-hidden ms-prism-ring shadow-2xl flex flex-col justify-between p-7 lg:p-9 min-h-[420px] bg-gradient-to-br from-[#07152e] to-[#1a1338]"
        >
          {/* Full-bleed fitted Kigali healthcare campus photography */}
          <img
            src={visionHeroImg}
            alt="Modern glass hospital campus nestled against misty green hills of Rwanda under a prismatic sunrise"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          {/* Calibrated contrast scrim */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#050b18]/94 via-[#08132c]/72 to-[#0b1838]/48" />
          <div className="absolute top-0 inset-x-0 h-1 ms-rainbow-bar" />

          <div className="relative z-10">
            <p className="text-xs font-medium tracking-wide text-cyan-200">
              MediSentinel 2.0 · Republic of Rwanda
              {hasSimulatedData ? ' · SIMULATED DATA' : ''}
            </p>
            <h1 className="mt-4 text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.1] text-white">
              Intelligent Healthcare.{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-violet-300 to-amber-200 bg-clip-text text-transparent">
                Stronger Systems.
              </span>
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-slate-200">
              Connecting Rwanda&apos;s hospitals, health centres, and pharmacies with real-time medicine
              visibility, shortage alerts, and intelligent redistribution decisions.
            </p>
            <p className="mt-3 text-xs font-medium text-violet-200">
              A Smarter Way to Protect Every Life.
            </p>
          </div>

          <div className="relative z-10 mt-8">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="ms-btn-prism inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl whitespace-nowrap"
              >
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenLisaWithPrompt(
                    'Give me a national medicine availability overview and highlight urgent shortages.'
                  )
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-md rounded-xl transition-colors whitespace-nowrap"
              >
                <Bot className="w-4 h-4 text-cyan-300" />
                Ask LISA AI
              </button>
            </div>

            <div className="mt-7 pt-4 border-t border-white/15 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                Human-approved transfers
              </span>
              <span aria-hidden="true">·</span>
              <span>Ministry of Health &amp; RISA ready</span>
            </div>
          </div>
        </motion.div>

        {/* B. Real-Time Three.js 3D Rwanda & Medical Shield */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1], delay: 0.06 }}
          className="xl:col-span-7 flex flex-col"
        >
          <RwandaHeroScene
            facilities={heroFacilities}
            recommendations={recommendations}
            theme={theme}
          />
        </motion.div>
      </section>

      {/* C. Spectrum Glass Live Database Metrics Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          {
            label: 'Total Facilities',
            value: metrics.total,
            color: 'text-[#0B1E3B] dark:text-white',
            bar: 'from-cyan-400 to-blue-500',
          },
          {
            label: 'Reporting Now',
            value: metrics.reporting,
            color: 'text-cyan-700 dark:text-cyan-300',
            bar: 'from-sky-400 to-cyan-500',
          },
          {
            label: 'Critical Shortages',
            value: metrics.critical,
            color: 'text-rose-600 dark:text-rose-300',
            bar: 'from-rose-400 to-pink-500',
          },
          {
            label: 'Excess Stock Sites',
            value: metrics.excess,
            color: 'text-violet-700 dark:text-violet-300',
            bar: 'from-violet-400 to-purple-500',
          },
          {
            label: 'Open Alerts',
            value: metrics.openAlerts,
            color: 'text-amber-600 dark:text-amber-300',
            bar: 'from-amber-400 to-orange-500',
          },
          {
            label: 'Pending Transfers',
            value: metrics.pendingRecs,
            color: 'text-emerald-700 dark:text-emerald-300',
            bar: 'from-emerald-400 to-teal-500',
          },
        ].map((item) => (
          <div
            key={item.label}
            className="ms-glass rounded-2xl overflow-hidden p-5 flex flex-col justify-between"
          >
            <div className={`absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r ${item.bar}`} />
            <span className="text-xs font-medium text-[var(--ms-text-secondary)]">{item.label}</span>
            <span className={`mt-2 text-3xl font-semibold font-mono tabular-nums ${item.color}`}>
              {item.value}
            </span>
          </div>
        ))}
      </section>

      {/* D. Our Vision — Iridescent Glass Heart & Mission Split */}
      <section className="ms-glass ms-prism-ring rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-5 relative min-h-[290px] lg:min-h-[380px] bg-gradient-to-br from-indigo-950 to-slate-950 overflow-hidden">
          <img
            src={heartGlassImg}
            alt="Iridescent crystalline glass heart protected inside a glowing translucent shield over a twilight botanical backdrop"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050b18]/75 via-transparent to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 text-white">
            <p className="text-xs font-medium text-cyan-200">Heart of Our Mission</p>
            <p className="text-sm font-semibold mt-0.5">A Smarter Way to Protect Every Life</p>
          </div>
        </div>

        <div className="lg:col-span-7 p-7 sm:p-9 lg:p-11 flex flex-col justify-center">
          <p className="text-xs font-semibold ms-rainbow-text w-fit">Our Vision for Rwanda</p>
          <h2 className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ms-text-primary)]">
            Zero Preventable Stock-Outs. Health Equity Across Every District.
          </h2>
          <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-[var(--ms-text-secondary)] max-w-2xl">
            We envision a connected healthcare ecosystem where every hospital, clinic, and rural
            health centre in Rwanda has timely access to essential medicines. By combining transparent
            national data with thoughtful AI guidance, MediSentinel turns fragmented inventory reports
            into coordinated life-saving action.
          </p>

          <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-[var(--ms-glass-edge)]">
            {[
              {
                icon: HeartPulse,
                title: 'Patient First',
                desc: 'Ensuring critical treatments remain available where families need care.',
                color: 'text-rose-500 dark:text-rose-300',
              },
              {
                icon: Compass,
                title: 'Shared Clarity',
                desc: 'Uniting Ministry, RISA, and district leaders on live verified data.',
                color: 'text-cyan-600 dark:text-cyan-300',
              },
              {
                icon: Truck,
                title: 'Balanced Supply',
                desc: 'Redirecting surplus medicines cleanly before expiry wastes vital stock.',
                color: 'text-violet-600 dark:text-violet-300',
              },
            ].map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div key={pillar.title} className="space-y-1.5">
                  <Icon className={`w-5 h-5 ${pillar.color}`} />
                  <h3 className="text-sm font-semibold text-[var(--ms-text-primary)]">{pillar.title}</h3>
                  <p className="text-xs leading-relaxed text-[var(--ms-text-secondary)]">
                    {pillar.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* E. Rich Health & Vision Photography Gallery */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ms-text-primary)]">
              Healthcare Vision in Action
            </h2>
            <p className="text-sm text-[var(--ms-text-secondary)] mt-1">
              From Kigali referral hospitals to community health centres across Rwanda&apos;s rolling hills.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline whitespace-nowrap"
          >
            Explore Live Map <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {GALLERY_STORIES.map((story, idx) => (
            <motion.article
              key={story.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.32, delay: idx * 0.05 }}
              className={`${story.span} group relative rounded-3xl overflow-hidden ms-prism-ring shadow-xl min-h-[290px] sm:min-h-[320px] bg-gradient-to-br ${story.fallbackGrad}`}
            >
              <img
                src={story.image}
                alt={story.alt}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#040a16]/90 via-[#061026]/42 to-transparent" />
              <div className="relative z-10 h-full flex flex-col justify-end p-6 sm:p-7">
                <p className="text-xs font-medium text-cyan-200">{story.category}</p>
                <h3 className="mt-1.5 text-xl font-bold text-white">{story.title}</h3>
                <p className="mt-2 text-sm text-slate-200 leading-relaxed max-w-xl">
                  {story.caption}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate(story.route)}
                  className="mt-4 w-fit inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-white/18 hover:bg-white/28 border border-white/25 backdrop-blur-md transition-colors whitespace-nowrap"
                >
                  {story.actionLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.article>
          ))}
        </div>
      </section>

      {/* F. MediSentinel Brand Journey Showcase (uploaded vision storyboard) */}
      <section className="ms-glass ms-prism-ring rounded-3xl overflow-hidden p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold ms-rainbow-text w-fit">Our Storyboard &amp; Vision</p>
            <h2 className="mt-1 text-xl sm:text-2xl font-bold text-[var(--ms-text-primary)]">
              From Challenge to Stronger Healthcare Communities
            </h2>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenLisaWithPrompt(
                'Summarize how MediSentinel helps Rwanda reduce medicine shortages and redistribute surplus stock.'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold ms-glass-subtle hover:border-violet-400/50 text-[var(--ms-text-primary)] transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-violet-500 dark:text-violet-300" />
            Ask LISA About Our Vision
          </button>
        </div>

        <div className="relative rounded-2xl overflow-hidden border border-[var(--ms-glass-edge)] bg-[#061024]">
          <img
            src="/assets/aistudio/MediSentinel__Smarter_Healthcare__Stronger_Communities__1__5b9d9bcc.png"
            alt="MediSentinel visual journey showing the healthcare challenge, live Rwanda map, technology dashboard, redistribution solutions, and national vision"
            referrerPolicy="no-referrer"
            className="w-full h-auto object-contain block"
          />
        </div>
      </section>

      {/* G. Platform Capabilities */}
      <section>
        <div className="mb-5">
          <h2 className="text-2xl font-bold tracking-tight text-[var(--ms-text-primary)]">
            Unified National Healthcare Capabilities
          </h2>
          <p className="text-sm text-[var(--ms-text-secondary)] mt-1">
            Six integrated pillars connecting every facility to centralized decision intelligence.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {CAPABILITIES.map((cap, idx) => {
            const Icon = cap.icon;
            return (
              <motion.div
                key={cap.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.3, delay: idx * 0.04 }}
                className="ms-glass rounded-2xl overflow-hidden p-6 hover:-translate-y-0.5 transition-transform"
              >
                <div className={`absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r ${cap.bar}`} />
                <div
                  className={`w-10 h-10 rounded-xl bg-gradient-to-br border flex items-center justify-center mb-4 ${cap.accent}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-semibold text-[var(--ms-text-primary)]">{cap.title}</h3>
                <p className="text-sm text-[var(--ms-text-secondary)] mt-2 leading-relaxed">
                  {cap.desc}
                </p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* H. Live Platform Preview */}
      <section className="ms-glass ms-prism-ring rounded-3xl p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
        <div className="lg:col-span-5 space-y-4">
          <p className="text-xs font-semibold ms-rainbow-text w-fit">
            Live Database Preview{hasSimulatedData ? ' · SIMULATED' : ''}
          </p>
          <h2 className="text-2xl font-bold text-[var(--ms-text-primary)]">
            Evidence-Driven Medicine Visibility Across Rwanda
          </h2>
          <p className="text-sm text-[var(--ms-text-secondary)] leading-relaxed">
            Every chart, facility marker, alert, and LISA briefing reads directly from the active
            MediSentinel database. Currently monitoring{' '}
            <span className="font-mono font-semibold tabular-nums text-[var(--ms-text-primary)]">
              {inventory.length}
            </span>{' '}
            medicine stock records across{' '}
            <span className="font-mono font-semibold tabular-nums text-[var(--ms-text-primary)]">
              {facilities.length}
            </span>{' '}
            healthcare facilities.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="ms-btn-prism px-4 py-2 text-xs font-semibold rounded-xl whitespace-nowrap"
            >
              Explore Live Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate('intelligence')}
              className="px-4 py-2 text-xs font-medium text-[var(--ms-text-primary)] ms-glass-subtle rounded-xl hover:bg-white/60 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              Review Redistributions
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={previewChartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: chartTick }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: chartTick }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  background: theme === 'dark' ? 'rgba(10,21,41,0.94)' : 'rgba(255,255,255,0.96)',
                  borderColor: theme === 'dark' ? 'rgba(196,214,255,0.28)' : 'rgba(15,23,42,0.12)',
                  color: theme === 'dark' ? '#f8fafc' : '#0b1e3b',
                  fontSize: 12,
                }}
              />
              <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={50}>
                {previewChartData.map((entry, idx) => (
                  <Cell key={idx} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
