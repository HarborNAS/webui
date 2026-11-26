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

  it.each([403, 404])('leaves the native dashboard alone for HTTP %i', (status) => {
    const page = create();
    page.inject(HttpTestingController).expectOne(url).flush(null, { status, statusText: 'Unavailable' });
    page.detectChanges();
    expect(page.query('mat-card')).toBeNull();
  });

  it('labels a second-pool drill as a verified test file rather than project-wide recovery', () => {
    const page = create();
    const project = { ...report.projects[0], restore_verification: 'second_pool_drill_verified', last_verified_at: 1795680001 };
    page.inject(HttpTestingController).expectOne(url).flush({ ...report, stale: false, projects: [project] });
    page.detectChanges();
    expect(page.element.textContent).toContain('Test file restored and verified from the second pool');
    expect(page.element.textContent).toContain('Last recovery drill');
    expect(page.element.textContent).not.toContain('Stale report');
  });

  it('ignores malformed and unsupported reports', () => {
    const page = create();
    page.inject(HttpTestingController).expectOne(url).flush({ ...report, projects: [{ project: 'incomplete' }] });
    page.detectChanges();
    expect(page.query('mat-card')).toBeNull();
  });
});
