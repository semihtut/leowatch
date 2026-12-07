/**
 * Shared briefing rules: validation (severity D2, sources D4, headline D5) and
 * the index entry / stats builders used by add-briefing.cjs and migrate-briefings.cjs.
 */
const fs = require('fs');
const path = require('path');

const REQUIRED_FIELDS = [
  'briefing_id', 'title', 'generated_date', 'status', 'severity', 'cves', 'tags',
  'affected_products', 'sources_analyzed', 'sources', 'timeline', 'simple_summary',
  'mitre_attack', 'detection_guidance', 'immediate_actions', 'platforms',
];
// Fixed platform vocabulary (owner, 2026-12-07); the app reads the same file.
const PLATFORMS = require('../../src/data/platforms.json');
const PLATFORM_IDS = PLATFORMS.map((p) => p.id);

/** @returns {string[]} problems with a platforms array; empty means valid. */
function validatePlatforms(platforms) {
  if (!Array.isArray(platforms)) return [`platforms must be an array of: ${PLATFORM_IDS.join(', ')} (may be empty)`];
  const errors = [];
  platforms.forEach((p, i) => {
    if (!PLATFORM_IDS.includes(p)) errors.push(`platforms: unknown platform "${p}" (use: ${PLATFORM_IDS.join(', ')})`);
    if (platforms.indexOf(p) !== i) errors.push(`platforms: "${p}" listed twice`);
  });
  return errors;
}
const SEVERITY_LEVELS = ['Critical', 'High', 'Medium', 'Low'];
const SOURCE_TYPES = ['Research', 'Vendor Advisory', 'Government', 'News'];

// Owner decision 2026-12-06: 3 qualifying sources are enough for every briefing (was 8).
const MIN_SOURCES = 3;
const MAX_HEADLINE = 80;

// Forums, aggregators and SEO blogs. They may stay in `sources` but do not count toward MIN_SOURCES.
const LOW_TIER_DOMAINS = [
  'windowsforum.com', 'cyberkendra.com', 'threadlinqs.com', 'brandefense.io',
  'medium.com', 'linkedin.com', 'reddit.com', 'youtube.com', 'youtu.be',
  // Rewrite aggregators and auto-generated CVE pages found in the 2026-12 source audit.
  'cybersecuritynews.com', 'securityonline.info', 'gbhackers.com', 'cyberpress.org', 'cvefeed.io',
  'vulert.com', 'thehackerwire.com', 'offseq.com', 'threatint.eu', 'rescana.com', 'dev.to',
  'zerohour.day', 'gazewire.com', 'hitechub.com',
];
// Primary records for a CVE.
const PRIMARY_RECORD_DOMAINS = [
  'cve.org', 'cve.mitre.org', 'nvd.nist.gov', 'cisa.gov', 'cert.europa.eu', 'cert.org',
  // Nordic national CERTs / NCSCs.
  'kyberturvallisuuskeskus.fi', 'cert.se', 'nsm.no', 'cfcs.dk', 'cert.is',
];

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}
const onDomain = (url, domains) => {
  const host = hostOf(url);
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
};
const isLowTier = (url) => onDomain(url, LOW_TIER_DOMAINS);
const isPrimaryRecord = (url) => onDomain(url, PRIMARY_RECORD_DOMAINS);
const countQualifyingSources = (sources) => sources.filter((s) => s && !isLowTier(s.url)).length;

const hasCvss = (cvss) => typeof cvss === 'number' && cvss > 0;

function cvssBand(cvss) {
  if (cvss >= 9.0) return 'Critical';
  if (cvss >= 7.0) return 'High';
  if (cvss >= 4.0) return 'Medium';
  return 'Low';
}

/** D2: with CVSS the level is exactly the CVSS band; null when there is no CVSS (cannot be judged). */
function expectedLevel(severity = {}) {
  if (!hasCvss(severity.cvss)) return null;
  return cvssBand(severity.cvss); // KEV / exploitation have their own badges and never change the level
}

function validateSeverity(severity, errors) {
  if (!severity || typeof severity !== 'object') {
    errors.push('severity must be an object');
    return;
  }
  if (!SEVERITY_LEVELS.includes(severity.level)) {
    errors.push(`Invalid severity level. Expected one of: ${SEVERITY_LEVELS.join(', ')}`);
  }
  if (severity.cvss != null && (typeof severity.cvss !== 'number' || severity.cvss < 0 || severity.cvss > 10)) {
    errors.push('Invalid CVSS score. Must be between 0 and 10');
  }
  if ('exploited_in_wild' in severity && typeof severity.exploited_in_wild !== 'boolean') {
    errors.push('severity.exploited_in_wild must be a boolean');
  }
  if (!SEVERITY_LEVELS.includes(severity.level) || !hasCvss(severity.cvss) || severity.cvss > 10) return;

  const band = expectedLevel(severity);
  if (severity.level !== band) {
    errors.push(`Severity ${severity.level} does not match CVSS ${severity.cvss}, which is ${band}`);
  }
}

/**
 * options.requireHeadline: headline mandatory (new adds). Default false.
 * Returns errors (blocking) plus warnings. `qualityErrors` are the source-quality subset of
 * `errors`, so callers can tell structural breakage from content-quality failures.
 */
function validateBriefing(briefing, options = {}) {
  const { requireHeadline = false } = options;
  const errors = [];
  const warnings = [];
  const qualityErrors = [];
  const done = () => ({ valid: errors.length === 0, errors, warnings, qualityErrors });

  for (const field of REQUIRED_FIELDS) {
    if (!(field in briefing)) errors.push(`Missing required field: ${field}`);
  }
  if (errors.length > 0) return done();

  if (!/^TB-\d{4}-\d{2}-\d{2}-\d{3}$/.test(briefing.briefing_id)) {
    errors.push(`Invalid briefing_id format. Expected: TB-YYYY-MM-DD-XXX, got: ${briefing.briefing_id}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(briefing.generated_date)) {
    errors.push('Invalid generated_date format. Expected: YYYY-MM-DD');
  }

  validateSeverity(briefing.severity, errors);
  errors.push(...validatePlatforms(briefing.platforms));

  if ('featured' in briefing && typeof briefing.featured !== 'boolean') {
    errors.push('featured must be a boolean');
  }

  // Headline (D5)
  if (briefing.headline == null || briefing.headline === '') {
    if (requireHeadline) errors.push(`Missing headline (required, max ${MAX_HEADLINE} characters)`);
  } else if (typeof briefing.headline !== 'string') {
    errors.push('headline must be a string');
  } else {
    if (briefing.headline.length > MAX_HEADLINE) {
      errors.push(`headline is ${briefing.headline.length} characters (max ${MAX_HEADLINE})`);
    }
    if (/CVE-\d{4}-\d+/i.test(briefing.headline)) warnings.push('headline should not list CVE IDs');
    if (/cvss/i.test(briefing.headline)) warnings.push('headline should not mention CVSS');
    if ((briefing.headline.match(/[—–]/g) || []).length > 1) warnings.push('headline has a dash chain; keep it plain');
  }

  // Sources
  const sources = Array.isArray(briefing.sources) ? briefing.sources : [];
  sources.forEach((source, i) => {
    if (!source.name || !source.url || !source.date || !source.type) {
      errors.push(`Source ${i + 1} missing required fields (name, url, date, type)`);
    }
    if (source.type && !SOURCE_TYPES.includes(source.type)) {
      warnings.push(`Source ${i + 1} has non-standard type: ${source.type}`);
    }
  });

  const quality = (message) => {
    errors.push(message);
    qualityErrors.push(message);
  };
  const qualifying = countQualifyingSources(sources.filter((s) => s && s.url));
  if (qualifying < MIN_SOURCES) {
    quality(`Needs at least ${MIN_SOURCES} sources excluding low-tier domains (${LOW_TIER_DOMAINS.join(', ')}); found ${qualifying}`);
  }
  if (briefing.sources_analyzed !== sources.length) {
    warnings.push(`sources_analyzed (${briefing.sources_analyzed}) differs from sources.length (${sources.length})`);
  }

  const hasVendor = sources.some((s) => s.type === 'Vendor Advisory');
  const hasPrimary = sources.some((s) => s.url && isPrimaryRecord(s.url));
  if (Array.isArray(briefing.cves) && briefing.cves.length > 0) {
    if (!hasVendor && !hasPrimary) {
      quality('CVE briefing needs a Vendor Advisory source or a primary record (CVE.org, NVD, CISA, CERT)');
    } else if (!hasVendor) {
      warnings.push('No Vendor Advisory source (add one when a vendor product is affected)');
    } else if (!hasPrimary) {
      warnings.push('No primary record source (CVE.org, NVD, CISA, CERT) for a CVE briefing');
    }
  } else if (!hasVendor) {
    warnings.push('No Vendor Advisory source (add one when a vendor product is affected)');
  }

  if (briefing.simple_summary) {
    const summaryFields = ['what_happened', 'who_is_affected', 'what_attackers_do', 'what_you_should_do', 'why_this_is_serious'];
    for (const field of summaryFields) {
      if (!(field in briefing.simple_summary)) errors.push(`Missing simple_summary.${field}`);
    }
    if (briefing.simple_summary.what_attackers_do && !briefing.simple_summary.what_attackers_do.includes('Step')) {
      warnings.push('what_attackers_do should use "Step 1:", "Step 2:" format for proper visualization');
    }
  }

  if (Array.isArray(briefing.immediate_actions)) {
    briefing.immediate_actions.forEach((action, i) => {
      if (typeof action.priority !== 'number') warnings.push(`Immediate action ${i + 1} missing numeric priority`);
    });
  }
  return done();
}

/** Index card for public/data/index.json (headline only when present). */
function buildEntry(briefing) {
  const entry = { id: briefing.briefing_id, title: briefing.title };
  if (briefing.headline) entry.headline = briefing.headline;
  Object.assign(entry, {
    severity: briefing.severity.level,
    date: briefing.generated_date,
    cves: briefing.cves,
    tags: briefing.tags.slice(0, 6),
    platforms: briefing.platforms,
    sourcesCount: briefing.sources_analyzed,
    excerpt: briefing.simple_summary.what_happened.substring(0, 200) + '...',
  });
  if (briefing.featured === true) entry.featured = true;
  return entry;
}

/** Stats from the listed briefings only. */
function computeStats(briefingsDir, ids) {
  const counts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
  let cisaKev = 0;
  let totalSources = 0;
  let activeExploits = 0;
  let total = 0;
  for (const id of ids) {
    let b;
    try {
      b = JSON.parse(fs.readFileSync(path.join(briefingsDir, `${id}.json`), 'utf-8'));
    } catch {
      continue; // listed but unreadable: not counted
    }
    total++;
    if (b.severity?.level in counts) counts[b.severity.level]++;
    if (b.severity?.cisa_kev) cisaKev++;
    if (b.severity?.cisa_kev === true || b.severity?.exploited_in_wild === true ||
        (Array.isArray(b.tags) && b.tags.includes('actively-exploited'))) activeExploits++;
    if (b.sources_analyzed) totalSources += b.sources_analyzed;
  }
  return {
    total,
    critical: counts.Critical,
    high: counts.High,
    medium: counts.Medium,
    low: counts.Low,
    cisaKev,
    activeExploits,
    totalSources,
  };
}

function featuredId(entries) {
  return entries.find((b) => b.severity === 'Critical')?.id ?? null;
}

module.exports = {
  PLATFORMS, PLATFORM_IDS, validatePlatforms,
  REQUIRED_FIELDS, SEVERITY_LEVELS, SOURCE_TYPES, MIN_SOURCES, MAX_HEADLINE,
  LOW_TIER_DOMAINS, PRIMARY_RECORD_DOMAINS,
  isLowTier, isPrimaryRecord, countQualifyingSources,
  cvssBand, expectedLevel, hasCvss, validateBriefing, buildEntry, computeStats, featuredId,
};
