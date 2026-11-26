import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createComponentFactory } from '@ngneat/spectator/jest';
import { ProjectProtectionCardComponent } from './project-protection-card.component';

describe('ProjectProtectionCardComponent', () => {
  const create = createComponentFactory({
    component: ProjectProtectionCardComponent,
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const url = '/api/harbor-beacon/product-jobs/protection-status';
  const report = {
    schema_version: 1, generated_at: 1795680000, stale: true,
    projects: [{
      project: 'Studio A', source_pool: 'DEGRADED', snapshot_count: 4,
      replica_pool: 'OFFLINE', replica_snapshot_count: null, matching_versions: null,
      replication_status: 'failed', restore_verification: 'not_assessed',
    }],
    model: { gpu: 'no_render_device', answer_model: 'health_ok_inference_unverified' },
  };

  it('shows the sample time, stale warning, pool and model evidence, without asserting a restore succeeded', () => {
    const page = create();
    const request = page.inject(HttpTestingController).expectOne(url);
    expect(request.request.method).toBe('GET');
    request.flush(report);
    page.detectChanges();
    for (const label of ['Studio A', 'Stale report', 'DEGRADED', 'OFFLINE', 'Failed', 'Unknown',
      'Recovery has not been tested', 'No render device', 'Health check passed; inference unverified']) {
      expect(page.element.textContent).toContain(label);
    }
    page.inject(HttpTestingController).verify();
  });

  it.each([401, 403, 404])('leaves the native dashboard alone for HTTP %i', (status) => {
    const page = create();
    page.inject(HttpTestingController).expectOne(url).flush(null, { status, statusText: 'Unavailable' });
    page.detectChanges();
    expect(page.query('mat-card')).toBeNull();
  });

  it('can retry an unavailable report without displaying unverified project data', () => {
    const page = create();
    const http = page.inject(HttpTestingController);
    http.expectOne(url).flush({ error: 'Protection report is unavailable' }, { status: 503, statusText: 'Unavailable' });
    page.detectChanges();
    expect(page.element.textContent).toContain('The protection report is unavailable.');
    expect(page.element.textContent).not.toContain('Recovery has not been tested');
    page.click('button');
    const retry = http.expectOne(url);
    expect(retry.request.method).toBe('GET');
    retry.flush(report);
    page.detectChanges();
    expect(page.element.textContent).toContain('Studio A');
    expect(page.element.textContent).not.toContain('The protection report is unavailable.');
    http.verify();
  });

  it('labels a second-pool drill as a verified test file rather than project-wide recovery', () => {
    const page = create();
    const project = { ...report.projects[0], restore_verification: 'second_pool_drill_verified', last_verified_at: 1795679990 };
    page.inject(HttpTestingController).expectOne(url).flush({ ...report, stale: false, projects: [project] });
    page.detectChanges();
    expect(page.element.textContent).toContain('Test file restored and verified from the second pool');
    expect(page.element.textContent).toContain('Last recovery drill');
    expect(page.element.textContent).not.toContain('Stale report');
  });

  it('withholds verification when a drill receipt is dated after the report', () => {
    const page = create();
    const project = { ...report.projects[0], restore_verification: 'second_pool_drill_verified', last_verified_at: report.generated_at + 1 };
    page.inject(HttpTestingController).expectOne(url).flush({ ...report, projects: [project] });
    page.detectChanges();
    expect(page.element.textContent).not.toContain('Test file restored and verified');
    expect(page.element.textContent).not.toContain('Last recovery drill');
  });

  it('shows the creation times of the latest source and shared versions independently of replication completion', () => {
    const page = create();
    const project = {
      ...report.projects[0], matching_versions: 1,
      latest_snapshot_at: 1795679999, latest_matched_snapshot_at: 1795593600,
    };
    page.inject(HttpTestingController).expectOne(url).flush({ ...report, projects: [project] });
    page.detectChanges();
    const labels = page.queryAll('dt');
    for (const label of ['Latest source snapshot created', 'Latest version present on both pools (creation time)']) {
      const shown = labels.find((element) => element.textContent?.trim() === label)?.nextElementSibling?.textContent;
      expect(shown).toContain('2026');
    }
    expect(page.element.textContent).not.toContain('Last replication finished');
  });

  it('does not display a missing or future version time as a usable snapshot timestamp', () => {
    const page = create();
    const project = {
      ...report.projects[0], latest_snapshot_at: null, latest_matched_snapshot_at: report.generated_at + 1,
    };
    page.inject(HttpTestingController).expectOne(url).flush({ ...report, projects: [project] });
    page.detectChanges();
    const labels = page.queryAll('dt');
    for (const label of ['Latest source snapshot created', 'Latest version present on both pools (creation time)']) {
      expect(labels.find((e) => e.textContent?.trim() === label)?.nextElementSibling?.textContent?.trim()).toBe('Unknown');
    }
  });

  it('ignores malformed and unsupported reports', () => {
    const page = create();
    page.inject(HttpTestingController).expectOne(url).flush({ ...report, projects: [{ project: 'incomplete' }] });
    page.detectChanges();
    expect(page.query('mat-card')).toBeNull();
  });
});
