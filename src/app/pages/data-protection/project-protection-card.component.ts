import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { TranslateModule } from '@ngx-translate/core';
import { catchError, exhaustMap, map, of, startWith, Subject } from 'rxjs';
import {
  harborAssistantBeaconApiUrl, harborAssistantGateRequiresUserToken,
} from 'app/pages/harbor-assistant/services/harbor-assistant-api-prefix';

interface ProjectProtection {
  project: string;
  source_pool: string;
  snapshot_count: number | null;
  latest_snapshot_at?: number | null;
  replica_pool: string | null;
  replica_snapshot_count: number | null;
  matching_versions: number | null;
  latest_matched_snapshot_at?: number | null;
  replication_status: string;
  failed_replication_task_ids?: unknown;
  restore_verification: string;
  last_verified_at?: number | null;
}

interface ProtectionReport {
  schema_version: 1;
  generated_at: number;
  stale: boolean;
  projects: ProjectProtection[];
  model: { gpu: string; answer_model: string };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isCount(value: unknown): boolean {
  return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
}

function isReport(value: unknown): value is ProtectionReport {
  return isRecord(value) && value.schema_version === 1 && typeof value.stale === 'boolean'
    && typeof value.generated_at === 'number' && Number.isSafeInteger(value.generated_at) && value.generated_at > 0
    && isRecord(value.model) && typeof value.model.gpu === 'string' && typeof value.model.answer_model === 'string'
    && Array.isArray(value.projects) && value.projects.length > 0 && value.projects.length <= 32
    && value.projects.every((p: unknown) => isRecord(p) && typeof p.project === 'string'
      && typeof p.source_pool === 'string' && (p.replica_pool === null || typeof p.replica_pool === 'string')
      && isCount(p.snapshot_count) && isCount(p.replica_snapshot_count) && isCount(p.matching_versions)
      && (p.latest_snapshot_at === undefined || isCount(p.latest_snapshot_at))
      && (p.latest_matched_snapshot_at === undefined || isCount(p.latest_matched_snapshot_at))
      && (p.last_verified_at === undefined || isCount(p.last_verified_at))
      && typeof p.replication_status === 'string' && typeof p.restore_verification === 'string');
}

const evidenceLabels = new Map<string, string>([
  ['no_matching_task', 'No matching replication task'], ['no_replica_binding', 'No replica configured'],
  ['disabled', 'Disabled'], ['failed', 'Failed'], ['running', 'Running'], ['configured', 'Configured'],
  ['last_run_finished', 'Last replication finished'], ['not_assessed', 'Recovery has not been tested'],
  ['snapshot_drill_verified', 'Snapshot test file restored and verified'],
  ['second_pool_drill_verified', 'Test file restored and verified from the second pool'],
  ['render_device_present', 'Render device present'], ['no_render_device', 'No render device'],
  ['unconfigured', 'Not configured'], ['unavailable', 'Unavailable'],
  ['health_ok_inference_unverified', 'Health check passed; inference unverified'],
]);

@Component({
  selector: 'ix-project-protection-card',
  templateUrl: './project-protection-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, MatButtonModule, TranslateModule, DatePipe],
  styles: [':host { display: contents; } dl { display: grid; grid-template-columns: auto 1fr; gap: .25rem 1rem; }'],
})
export class ProjectProtectionCardComponent {
  private readonly http = inject(HttpClient);
  protected readonly refresh = new Subject<void>();

  protected readonly report = toSignal(harborAssistantGateRequiresUserToken() ? this.refresh.pipe(
    startWith(undefined),
    exhaustMap(() => this.http.get<unknown>(harborAssistantBeaconApiUrl('/product-jobs/protection-status')).pipe(
      map((response) => isReport(response) ? response : null),
      catchError((err: unknown) => of(err instanceof HttpErrorResponse && err.status === 503
        ? 'unavailable' as const : null)),
    )),
  ) : of(null));

  protected evidenceLabel(value: string): string {
    return evidenceLabels.get(value) ?? 'Unknown';
  }

  protected failedTaskIds(ids: unknown): string | null {
    if (!Array.isArray(ids) || !ids.length
        || !ids.every((id: unknown) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)) {
      return null;
    }
    return [...new Set(ids)].join(', ');
  }

  protected versionTime(epoch: number | null | undefined, count: number | null, observedAt: number): number | null {
    return count && epoch && epoch <= observedAt ? epoch * 1000 : null;
  }

  protected restoreLabel(project: ProjectProtection, observedAt: number): string {
    if (project.restore_verification.endsWith('_drill_verified')
        && (!project.last_verified_at || project.last_verified_at > observedAt)) {
      return 'Unknown';
    }
    return this.evidenceLabel(project.restore_verification);
  }
}
