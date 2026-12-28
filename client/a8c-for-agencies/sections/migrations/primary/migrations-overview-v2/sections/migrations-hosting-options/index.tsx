import { Button, Card, ExternalLink, Tooltip } from '@wordpress/components';
import { TranslateResult, useTranslate } from 'i18n-calypso';
import { useCallback, useState } from 'react';
import PageSection from 'calypso/a8c-for-agencies/components/page-section';
import { A4A_MARKETPLACE_HOSTING_LINK } from 'calypso/a8c-for-agencies/components/sidebar-menu/lib/constants';
import SiteConfigurationsModal from 'calypso/a8c-for-agencies/components/site-configurations-modal';
import { useRandomSiteName } from 'calypso/a8c-for-agencies/components/site-configurations-modal/use-random-site-name';
import useFetchDevLicenses from 'calypso/a8c-for-agencies/data/purchases/use-fetch-dev-licenses';
import useSiteCreatedCallback from 'calypso/a8c-for-agencies/hooks/use-site-created-callback';
import PressableBanner from 'calypso/assets/images/a8c-for-agencies/pressable-card-banner.svg';
import WPCOMBanner from 'calypso/assets/images/a8c-for-agencies/wpcom-card-banner.svg';
import { useDispatch, useSelector } from 'calypso/state';
import { hasApprovedAgencyStatus } from 'calypso/state/a8c-for-agencies/agency/selectors';
import { recordTracksEvent } from 'calypso/state/analytics/actions';

import './style.scss';

const PRESSABLE_CONTACT_LINK = 'https://pressable.com/request-demo';

function HostingOptionCard( {
	banner,
	title,
	description,
	footnote,
	buttons,
}: {
	banner: string;
	title: TranslateResult;
	description: TranslateResult;
	footnote?: TranslateResult;
	buttons: React.ReactNode;
} ) {
	return (
		<Card className="migrations-hosting-options-card">
			<img src={ banner } alt="" className="migrations-hosting-options-card__banner" />
			<div className="migrations-hosting-options-card__content">
				<h3 className="migrations-hosting-options-card__title">{ title }</h3>
				<p className="migrations-hosting-options-card__description">{ description }</p>
				{ footnote && (
					<span className="migrations-hosting-options-card__footnote">{ footnote }</span>
				) }
			</div>
			<div className="migrations-hosting-options-card__footer">{ buttons }</div>
		</Card>
	);
}

export default function MigrationsHostingOptions() {
	const translate = useTranslate();
	const dispatch = useDispatch();

	const isAgencyApproved = useSelector( hasApprovedAgencyStatus );

	const { data: devLicenses } = useFetchDevLicenses();

	const availableDevSites = devLicenses?.available;

	const [ showWPCOMDevSiteConfigurationsModal, setShowWPCOMDevSiteConfigurationsModal ] =
		useState( false );

	const { randomSiteName, isRandomSiteNameLoading, refetchRandomSiteName } = useRandomSiteName();

	const onCreateSiteSuccess = useSiteCreatedCallback( refetchRandomSiteName );

	const onSchedulePressableDemoClick = useCallback( () => {
		dispatch(
			recordTracksEvent( 'calypso_a4a_migrations_hosting_options_schedule_pressable_demo_click' )
		);
	}, [ dispatch ] );

	const onClickCreateWPCOMDevSite = useCallback( () => {
		dispatch(
			recordTracksEvent( 'calypso_a4a_migrations_hosting_options_create_wpcom_dev_site_click' )
		);
		setShowWPCOMDevSiteConfigurationsModal( true );
	}, [ dispatch, setShowWPCOMDevSiteConfigurationsModal ] );

	const onHideWPCOMDevSiteConfigurationsModal = useCallback( () => {
		setShowWPCOMDevSiteConfigurationsModal( false );
	}, [ setShowWPCOMDevSiteConfigurationsModal ] );

	const onClickHostingMarketplaceLink = useCallback( () => {
		dispatch(
			recordTracksEvent( 'calypso_a4a_migrations_hosting_options_hosting_marketplace_link_click' )
		);
	}, [ dispatch ] );

	const onClickPressableDemoLink = useCallback( () => {
		dispatch(
			recordTracksEvent( 'calypso_a4a_migrations_hosting_options_pressable_demo_link_click' )
		);
	}, [ dispatch ] );

	return (
		<PageSection
			heading={ translate( 'Unsure which host suits your needs?' ) }
			description={ translate( 'Take WordPress.com and Pressable for a spin.' ) }
		>
			<div className="migrations-hosting-options__container">
				<HostingOptionCard
					banner={ WPCOMBanner }
					title={ translate( 'Start building for free' ) }
					description={ translate(
						'Included in your membership to Automattic for Agencies. Develop up to 10 WordPress.com sites at once with free development licenses. Only pay when you launch!'
					) }
					footnote={ translate( '%(pendingSites)d of %(limit)d free licenses available', {
						args: {
							pendingSites: availableDevSites,
							limit: devLicenses?.limit,
						},
						comment:
							'%(pendingSites)d is the number of free licenses left, %(limit)d the total allowance.',
					} ) }
					buttons={ [
						<Tooltip
							key="create-dev-site-cta-button"
							text={
								! isAgencyApproved
									? translate(
											'Your agency is not yet approved. Please wait for approval before creating a development site.'
										)
									: undefined
							}
						>
							<span>
								<Button
									variant="secondary"
									disabled={ ! availableDevSites || ! isAgencyApproved }
									onClick={ onClickCreateWPCOMDevSite }
								>
									{ translate( 'Create a development site →' ) }
								</Button>
							</span>
						</Tooltip>,
					] }
				/>

				<HostingOptionCard
					banner={ PressableBanner }
					title={ translate( 'Managing over 50 sites? Schedule a demo' ) }
					description={ translate(
						'Schedule a personalized demo to explore Pressable’s advanced features for high-performing agencies! If you’re managing fewer sites, we invite you to watch our {{a}}pre-recorded demo{{/a}} and contact our Automattic for Agencies support with any additional questions.',
						{
							components: {
								a: (
									<ExternalLink
										href="https://href.li/?https://www.youtube.com/watch?v=GMNQYrp7tkQ"
										onClick={ onClickPressableDemoLink }
										children={ null }
									/>
								),
							},
						}
					) }
					buttons={ [
						<Button
							variant="secondary"
							key="schedule-pressable-demo-button"
							href={ PRESSABLE_CONTACT_LINK }
							target="_blank"
							rel="noopener noreferrer"
							onClick={ onSchedulePressableDemoClick }
						>
							{ translate( 'Schedule a demo ↗' ) }
						</Button>,
					] }
				/>
			</div>

			<div className="migrations-hosting-options__footnote">
				{ translate(
					'Need more details? Compare WordPress.com and Pressable plans on the {{a}}Hosting Marketplace{{/a}}.',
					{
						components: {
							a: (
								<a
									href={ A4A_MARKETPLACE_HOSTING_LINK }
									onClick={ onClickHostingMarketplaceLink }
								/>
							),
						},
					}
				) }
			</div>

			{ showWPCOMDevSiteConfigurationsModal && (
				<SiteConfigurationsModal
					closeModal={ onHideWPCOMDevSiteConfigurationsModal }
					randomSiteName={ randomSiteName }
					isRandomSiteNameLoading={ isRandomSiteNameLoading }
					onCreateSiteSuccess={ onCreateSiteSuccess }
				/>
			) }
		</PageSection>
	);
}
