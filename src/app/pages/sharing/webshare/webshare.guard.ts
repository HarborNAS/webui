import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { of } from 'rxjs';
import { map, take } from 'rxjs/operators';
import { harborCommunityExcludedFeatures } from 'app/constants/harbor-community-features.constant';
import { LicenseService } from 'app/services/license.service';

// `shouldShowWebshare$` only emits once the product type and entitlements are known, so the
// guard never redirects on a transient denial while they are still loading.
export const webShareGuard: CanActivateFn = () => {
  const router = inject(Router);
  if (harborCommunityExcludedFeatures.webshare) {
    return of(router.createUrlTree(['/sharing']));
  }

  const license = inject(LicenseService);

  return license.shouldShowWebshare$.pipe(
    take(1),
    map((shouldShow) => shouldShow || router.createUrlTree(['/sharing'])),
  );
};
