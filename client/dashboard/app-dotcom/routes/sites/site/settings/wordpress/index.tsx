import { HostingFeatures } from '@automattic/api-core';
import {
	siteBySlugQuery,
	siteWordPressPrereleaseQuery,
	siteWordPressTrackVersionsQuery,
	siteWordPressVersionQuery,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import InlineSupportLink from '../../../../../../components/inline-support-link';
import Notice from '../../../../../../components/notice';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import { Text } from '../../../../../../components/text';
import HostingFeatureGatedWithCallout from '../../../../../../sites/hosting-features/components/hosting-feature-gated-with-callout';
import { BetaProgramNotice } from '../../../../../../sites/wordpress-version/components/beta-program-notice';
import { EarlyAccessNotice } from '../../../../../../sites/wordpress-version/components/early-access-notice';
import { LatestVersionNotice } from '../../../../../../sites/wordpress-version/components/latest-version-notice';
import { VersionForm } from '../../../../../../sites/wordpress-version/components/version-form';
import { VersionSwitchNotice } from '../../../../../../sites/wordpress-version/components/version-switch-notice';
import { useVersionSwitch } from '../../../../../../sites/wordpress-version/hooks/use-version-switch';
import { getFormattedWordPressVersion } from '../../../../../../sites/wordpress-version/utils';
import { hasHostingFeature } from '../../../../../../utils/site-features';
import type { Site } from '@automattic/api-core';

function VersionManagement( { site }: { site: Site } ) {
	const { data: currentVersion } = useQuery( siteWordPressVersionQuery( site.ID ) );
	const versionSwitch = useVersionSwitch( site );
	const { isSwitching, switchedToBeta, switchedToLatest, backupState, targetVersion } =
		versionSwitch;

	// Resolve the target version tag (e.g. "beta") to a display string (e.g. "7.0-RC2").
	const { data: trackVersions } = useQuery( siteWordPressTrackVersionsQuery( site.ID ) );
	const latestVersion = trackVersions?.latest ?? '';
	const betaVersion = trackVersions?.beta ?? '';
	const versionsMatch = !! latestVersion && latestVersion === betaVersion;

	const { data: prerelease } = useQuery( siteWordPressPrereleaseQuery( site.ID ) );

	let notice;
	if ( versionsMatch ) {
		notice = null;
	} else if ( isSwitching ) {
		notice = (
			<VersionSwitchNotice
				backupState={ backupState }
				targetVersion={ targetVersion === 'beta' ? betaVersion : latestVersion }
				canRestoreBackup={ hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE ) }
				switchingToBeta={ targetVersion === 'beta' }
			/>
		);
	} else if ( switchedToLatest ) {
		notice = <LatestVersionNotice wpVersion={ latestVersion } />;
	} else if ( currentVersion === 'beta' && prerelease?.auto_enrolled ) {
		notice = (
			<EarlyAccessNotice
				site={ site }
				release={ prerelease.version }
				build={ betaVersion || prerelease.version }
			/>
		);
	} else if ( switchedToBeta || currentVersion === 'beta' ) {
		notice = <BetaProgramNotice site={ site } wpVersion={ betaVersion } />;
	}

	return (
		<Stack direction="column" gap="xl">
			{ notice }
			<VersionForm
				site={ site }
				currentVersion={ currentVersion }
				versionSwitch={ versionSwitch }
			/>
		</Stack>
	);
}

export default function SiteSettingsWordPressScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );

	const renderContent = () => {
		if ( isEnabled( 'dashboard/wp-beta-program' ) ) {
			return (
				<HostingFeatureGatedWithCallout
					site={ site }
					feature={ HostingFeatures.BACKUPS }
					upsellId="site-settings-wordpress"
					upsellPlanRequirement="any"
				>
					<VersionManagement site={ site } />
				</HostingFeatureGatedWithCallout>
			);
		}

		if ( site.is_wpcom_staging_site ) {
			return <VersionManagement site={ site } />;
		}

		return (
			<Notice>
				<Stack direction="column" gap="sm">
					<Text render={ <p /> }>
						{ sprintf(
							// translators: %s: WordPress version, e.g. 6.8
							__( 'Every WordPress.com site runs the latest WordPress version (%s).' ),
							getFormattedWordPressVersion( site )
						) }
					</Text>
					{ site.is_wpcom_atomic && (
						<Text render={ <p /> }>
							{ createInterpolateElement(
								__(
									'Switch to a staging site to test a beta version of the next WordPress release. <learnMoreLink />'
								),
								{
									learnMoreLink: <InlineSupportLink supportContext="switch-to-staging-site" />,
								}
							) }
						</Text>
					) }
				</Stack>
			</Notice>
		);
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title="WordPress"
					description={ __( 'Manage your WordPress version.' ) }
				/>
			}
		>
			{ renderContent() }
		</PageLayout>
	);
}
