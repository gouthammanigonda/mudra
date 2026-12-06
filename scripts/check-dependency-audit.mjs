import { readFileSync } from 'node:fs';

// Do not confuse registry/API errors with a successful security scan.
const report = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const counts = report.metadata?.vulnerabilities;
if (report.error || !counts || typeof report.advisories !== 'object' || !report.advisories) {
  throw new Error('Dependency audit unavailable or malformed; investigate before acceptance');
}
for (const level of ['info', 'low', 'moderate', 'high', 'critical']) {
  if (!Number.isInteger(counts[level]) || counts[level] < 0) {
    throw new Error('Invalid audit vulnerability counts');
  }
}
console.log('Vulnerability totals:', JSON.stringify(counts));
for (const advisory of Object.values(report.advisories)) {
  console.log(JSON.stringify({
    package: advisory.module_name,
    severity: advisory.severity,
    vulnerable: advisory.vulnerable_versions,
    patched: advisory.patched_versions,
    url: advisory.url,
  }));
}
if (counts.high > 0 || counts.critical > 0) {
  throw new Error('High/critical dependency advisories require remediation');
}
