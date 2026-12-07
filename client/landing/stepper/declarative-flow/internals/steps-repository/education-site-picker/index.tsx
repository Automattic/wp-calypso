import { Step } from '@automattic/onboarding';
import { Button } from '@wordpress/components';
import { useI18n } from '@wordpress/react-i18n';
import DocumentHead from 'calypso/components/data/document-head';
import QuerySites from 'calypso/components/data/query-sites';
import SiteSelector from 'calypso/components/site-selector';
import { useSelector } from 'calypso/state';
import getSites from 'calypso/state/selectors/get-sites';
import { hasAllSitesList } from 'calypso/state/sites/selectors';
import type { Step as StepType } from '../../types';
import type { SiteDetails } from '@automattic/data-stores';
import type { SiteId } from 'calypso/types';

/**
 * Sites the Student plan can upgrade: free WordPress.com sites the user manages.
 */
export const isUpgradableToStudentPlan = ( site: SiteDetails ): boolean =>
	!! (
		site.capabilities?.manage_options &&
		site.plan?.is_free &&
		! site.jetpack &&
		! site.is_wpcom_staging_site &&
		! site.options?.is_wpforteams_site &&
		! site.options?.is_domain_only
	);

const EducationSitePicker: StepType< {
	submits: { siteSlug: string; siteId: number } | { createNewSite: true };
} > = function EducationSitePicker( { navigation } ) {
	const { __ } = useI18n();
	const sites = useSelector( getSites ) as SiteDetails[];
	const hasLoadedSites = useSelector( hasAllSitesList );
	const hasUpgradableSite = sites.some( ( site ) => site && isUpgradableToStudentPlan( site ) );

	const onSiteSelect = ( siteId: SiteId ) => {
		const site = sites.find( ( candidate ) => candidate?.ID === siteId );
		if ( ! site ) {
			return;
		}
		navigation.submit?.( { siteSlug: site.slug, siteId: site.ID } );
	};

	const title = __( 'Choose the site to upgrade' );

	return (
		<>
			<DocumentHead title={ title } />
			<QuerySites allSites />
			<Step.CenteredColumnLayout
				columnWidth={ 6 }
				topBar={
					<Step.TopBar
						leftElement={
							navigation.goBack ? <Step.BackButton onClick={ navigation.goBack } /> : null
						}
					/>
				}
				heading={
					<Step.Heading
						text={ title }
						subText={ __( 'Only free sites can get the Student plan.' ) }
					/>
				}
			>
				{ hasLoadedSites && ! hasUpgradableSite ? (
					<div className="education-site-picker__empty">
						<p>{ __( 'You don’t have a free site to upgrade.' ) }</p>
						<Button
							variant="primary"
							onClick={ () => navigation.submit?.( { createNewSite: true } ) }
						>
							{ __( 'Create a new site' ) }
						</Button>
					</div>
				) : (
					<SiteSelector
						filter={ isUpgradableToStudentPlan }
						onSiteSelect={ onSiteSelect }
						showHiddenSites
					/>
				) }
			</Step.CenteredColumnLayout>
		</>
	);
};

export default EducationSitePicker;
