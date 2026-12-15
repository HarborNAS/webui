import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

/**
 * Closed-source TrueNAS 27.0 daemons excluded from HarborOS Community 27.0 builds.
 * Flip any flag to `false` to re-enable its navigation, cards, routes, services, and search entries.
 */
export const harborCommunityExcludedFeatures = {
  s3: true,
  webshare: true,
  truesearch: true,
  truenasConnect: true,
} as const;

export type HarborExcludedFeatureKey = keyof typeof harborCommunityExcludedFeatures;

export function harborExcludedFeatureGuard(
  feature: HarborExcludedFeatureKey,
  redirectTo: string[],
): CanActivateFn {
  return () => {
    if (harborCommunityExcludedFeatures[feature]) {
      return inject(Router).createUrlTree(redirectTo);
    }
    return true;
  };
}
