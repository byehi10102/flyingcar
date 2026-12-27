// Hidden City Auditor entry. This module is only imported when `?audit=1`
// is present in the URL, so normal play never loads or executes any of it.
export { installAudit } from './controller';
export type { AuditInstallArgs } from './controller';
export type { AuditFlag, AuditReport, AuditState } from './types';

export function auditFlagFromQuery(): string | null {
  if (typeof location === 'undefined') return null;
  return new URLSearchParams(location.search).get('flag');
}
