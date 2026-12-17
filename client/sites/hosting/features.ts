import { SiteExcerptData } from '@automattic/sites';

export function areHostingFeaturesSupported( site?: SiteExcerptData | null ) {
	const isWoAOrStagingOrFlexSite =
		!! site?.is_wpcom_atomic || !! site?.is_wpcom_staging_site || !! site?.is_wpcom_flex;
	const isPlanExpired = site?.plan?.expired;

	return isWoAOrStagingOrFlexSite && ! isPlanExpired;
}
