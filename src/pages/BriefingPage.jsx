import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Calendar, AlertTriangle, Shield, ExternalLink, Heart,
  FileText, Search, Code, BookOpen, Download, Printer
} from 'lucide-react';
import { useBriefing } from '../hooks/useBriefings';
import { useFavorites } from '../hooks/useFavorites';
import SeverityBadge from '../components/briefing/SeverityBadge';
import FeaturedStar from '../components/briefing/FeaturedStar';
import TagList from '../components/briefing/TagList';
import SimpleSummary from '../components/briefing/SimpleSummary';
import MitreMapping from '../components/briefing/MitreMapping';
import DetectionGuidance from '../components/briefing/DetectionGuidance';
import ImmediateActions from '../components/briefing/ImmediateActions';
import Timeline from '../components/briefing/Timeline';
import SourceList from '../components/briefing/SourceList';
import RelatedBriefings from '../components/briefing/RelatedBriefings';
import { useDocumentMeta } from '../hooks/useDocumentMeta';
import { platformById } from '../utils/platforms';

const tabs = [
  { id: 'overview', label: 'Overview', icon: FileText },
  { id: 'detection', label: 'Detection & Response', icon: Search },
  { id: 'technical', label: 'Technical', icon: Code },
  { id: 'sources', label: 'Sources', icon: BookOpen },
];

export default function BriefingPage() {
  const { id } = useParams();
  const { briefing, loading, error } = useBriefing(id);
  const { isFavorite, toggleFavorite } = useFavorites();
  const favorited = isFavorite(id);
  const [activeTab, setActiveTab] = useState('overview');
  const [pdfLoading, setPdfLoading] = useState(false);

  // Load the PDF renderer only when the user asks for a PDF.
  const handleExportPdf = async () => {
    if (pdfLoading || !briefing) return;
    setPdfLoading(true);
    try {
      const [{ pdf }, { default: BriefingPDF }] = await Promise.all([
        import('@react-pdf/renderer'),
        import('../components/briefing/BriefingPDF'),
      ]);
      const blob = await pdf(<BriefingPDF briefing={briefing} />).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${briefing.briefing_id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      console.error('PDF export failed', err);
      window.alert('The PDF could not be created. Please try again, or use Print instead.');
    } finally {
      setPdfLoading(false);
    }
  };

  // Dynamic SEO meta tags
  useDocumentMeta({
    title: briefing ? `${briefing.headline ?? briefing.title}` : 'Loading...',
    description: briefing
      ? `${briefing.severity?.level} severity. ${briefing.simple_summary?.what_happened?.slice(0, 150) || ''}`
      : undefined,
    path: `/briefing/${id}`,
    type: 'article',
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--text-muted)] border-t-transparent"></div>
      </div>
    );
  }

  if (error || !briefing) {
    return (
      <div className="text-center py-12">
        <p className="text-red-400 mb-4">Briefing not found</p>
        <Link to="/" className="text-pink-500 hover:text-pink-400">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Top bar with back button, favorite and export */}
      <div className="flex items-center justify-between no-print">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>
        <div className="flex items-center gap-2 no-print">
          {/* Print */}
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 rounded-full border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] transition-colors"
          >
            <Printer className="w-5 h-5" />
            <span className="text-sm font-medium hidden sm:inline">Print</span>
          </button>
          {/* PDF Export */}
          <button
            onClick={handleExportPdf}
            disabled={pdfLoading}
            className="flex items-center gap-2 px-4 py-2 rounded-full border border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)] transition-colors"
          >
            <Download className={`w-5 h-5 ${pdfLoading ? 'animate-pulse' : ''}`} />
            <span className="text-sm font-medium hidden sm:inline">
              {pdfLoading ? 'Generating...' : 'Export PDF'}
            </span>
          </button>
          {/* Favorite */}
          <button
            onClick={() => toggleFavorite(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-full border transition-colors ${
              favorited
                ? 'border-[var(--text-muted)] bg-[var(--bg-card-hover)] text-[var(--text-primary)]'
                : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
            }`}
          >
            <Heart className={`w-5 h-5 ${favorited ? 'fill-current' : ''}`} />
            <span className="text-sm font-medium hidden sm:inline">
              {favorited ? 'Saved' : 'Save'}
            </span>
          </button>
        </div>
      </div>

      {/* Severity Banner */}
      <div className="glass-card p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <SeverityBadge level={briefing.severity?.level} size="lg" />
              {briefing.featured === true && <FeaturedStar className="h-5 w-5" />}
              {briefing.severity?.cisa_kev && (
                <span className="flex items-center gap-1 rounded-full border border-[var(--border-default)] px-2.5 py-1 text-xs font-medium text-[var(--severity-critical)]">
                  <AlertTriangle className="w-3 h-3" />
                  CISA KEV
                </span>
              )}
            </div>
            <h1 className="max-w-3xl text-3xl font-medium leading-tight tracking-tight text-[var(--text-primary)] md:text-4xl">
              {briefing.headline ?? briefing.title}
            </h1>
            {briefing.headline && (
              <p className="text-base text-[var(--text-secondary)]">{briefing.title}</p>
            )}
            <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--text-secondary)]">
              <span className="flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                {new Date(briefing.generated_date).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
              {briefing.severity?.cvss && (
                <span className="flex items-center gap-1">
                  <Shield className="w-4 h-4" />
                  CVSS {briefing.severity.cvss}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* CVEs */}
        {briefing.cves && briefing.cves.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-4">
            {briefing.cves.map((cve) => (
              <a
                key={cve}
                href={`https://nvd.nist.gov/vuln/detail/${cve}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 rounded-full border border-[var(--border-default)] px-3 py-1 text-sm font-mono text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)] transition-colors"
              >
                {cve}
                <ExternalLink className="w-3 h-3" />
              </a>
            ))}
          </div>
        )}

        {/* Platforms: links to the platform pages */}
        {briefing.platforms?.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            {briefing.platforms.map((id) => (
              <Link
                key={id}
                to={`/platforms/${id}`}
                className="rounded-full border border-[var(--border-default)] px-3 py-1 text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)]"
              >
                {platformById(id)?.label ?? id}
              </Link>
            ))}
          </div>
        )}

        {/* Tags */}
        {briefing.tags && (
          <div className="mt-4">
            <TagList tags={briefing.tags} limit={10} />
          </div>
        )}
      </div>

      {/* Tab Navigation */}
      <div className="glass-card rounded-full p-1.5 no-print">
        <div role="tablist" aria-label="Briefing sections" className="flex flex-wrap gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={tab.label}
                onClick={() => setActiveTab(tab.id)}
                className={`
                  relative flex items-center gap-2 px-4 py-2 rounded-full font-medium text-sm transition-colors
                  ${isActive
                    ? 'text-[var(--pill-solid-fg)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }
                `}
              >
                {isActive && (
                  <motion.span
                    layoutId="briefing-tab-pill"
                    className="absolute inset-0 rounded-full bg-[var(--pill-solid-bg)]"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
                <Icon className="relative w-4 h-4" />
                <span className="relative hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div className="min-h-[400px]">
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Affected Products */}
            {briefing.affected_products && (
              <div className="glass-card p-5">
                <h3 className="text-sm font-medium text-[var(--text-muted)] uppercase tracking-wide mb-3">
                  Affected Products
                </h3>
                <div className="flex flex-wrap gap-2">
                  {briefing.affected_products.map((product) => (
                    <span
                      key={product}
                      className="px-3 py-1 text-sm bg-[var(--bg-secondary)] text-[var(--text-secondary)] rounded-lg"
                    >
                      {product}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Simple Summary */}
            <SimpleSummary summary={briefing.simple_summary} />
          </div>
        )}

        {/* Detection & Response Tab */}
        {activeTab === 'detection' && (
          <div className="space-y-6">
            {/* Two Column Layout for Detection */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Detection Guidance */}
              <div className="lg:col-span-2">
                <DetectionGuidance guidance={briefing.detection_guidance} />
              </div>
            </div>

            {/* Immediate Actions */}
            <ImmediateActions actions={briefing.immediate_actions} />

            {/* CISA Deadline */}
            {briefing.severity?.cisa_deadline && (
              <div className="glass-card p-5 border-red-500/30">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-400" />
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">CISA Remediation Deadline</p>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Federal agencies must address this vulnerability by{' '}
                      <span className="text-red-400 font-medium">
                        {new Date(briefing.severity.cisa_deadline).toLocaleDateString('en-US', {
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Technical Tab */}
        {activeTab === 'technical' && (
          <div className="space-y-6">
            {/* Two Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* MITRE ATT&CK */}
              <div className="lg:col-span-1">
                <MitreMapping mitre={briefing.mitre_attack} />
              </div>

              {/* Timeline */}
              <div className="lg:col-span-1">
                <Timeline events={briefing.timeline} />
              </div>
            </div>
          </div>
        )}

        {/* Sources Tab */}
        {activeTab === 'sources' && (
          <div className="space-y-6">
            <SourceList sources={briefing.sources} total={briefing.sources_analyzed} />
          </div>
        )}
      </div>

      {/* Related Briefings */}
      <RelatedBriefings briefing={briefing} mitreAttack={briefing.mitre_attack} />
    </div>
  );
}
