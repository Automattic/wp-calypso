import { sitesQuery } from '@automattic/api-queries';
import { localizeUrl } from '@automattic/i18n-utils';
import { ActionButtons, BackButton, NextButton } from '@automattic/onboarding';
import { useQuery } from '@tanstack/react-query';
import { ButtonGroup, Modal, Notice } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { useTranslate } from 'i18n-calypso';
import { useMemo, useState } from 'react';
import InlineSupportLink from 'calypso/components/inline-support-link';
import SitesDropdown from 'calypso/components/sites-dropdown';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';
import { getJetpackSiteCollisions, getUnmappedUrl } from 'calypso/lib/site/utils';
import { withoutHttp } from 'calypso/lib/url';
import { useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import getSites from 'calypso/state/selectors/get-sites';
import getIsSiteWPCOM from 'calypso/state/selectors/is-site-wpcom';
import { getSelectedSite, getSelectedSiteId } from 'calypso/state/ui/selectors';
import type { Site } from '@automattic/api-core';
import './style.scss';

// Matches how the Redux selectors compute a site's domain and title.
function addDomainAndTitle( sites: Site[] ) {
	const collisions = getJetpackSiteCollisions( sites );

	return sites.map( ( site ) => {
		const usesUnmappedUrl = site.options?.is_redirect || collisions.includes( site.ID );
		const domain = withoutHttp( ( usesUnmappedUrl && getUnmappedUrl( site ) ) || site.URL );

		return { ...site, domain, title: site.name?.trim() || domain };
	} );
}

function useOtherOwnedSites( isVisible: boolean ) {
	const targetSiteId = useSelector( getSelectedSiteId );
	const reduxSites = useSelector( getSites );
	const currentUserId = useSelector( getCurrentUserId );
	const isJetpack = isJetpackCloud();

	const {
		data: fetchedSites,
		isFetching,
		isError,
		refetch,
	} = useQuery( {
		...sitesQuery( 'all', { site_visibility: 'all', include_a8c_owned: false } ),
		enabled: isVisible && isJetpack,
	} );

	const isLoadingSites = isJetpack && isFetching && ! fetchedSites;
	const isErrorSites = isJetpack && isError && ! fetchedSites && ! isFetching;

	const eligibleSites = useMemo( () => {
		let sourceSites;
		if ( isJetpack ) {
			sourceSites = fetchedSites ? addDomainAndTitle( fetchedSites ) : [];
		} else {
			sourceSites = reduxSites;
		}

		return sourceSites.filter(
			( site ): site is NonNullable< typeof site > =>
				site != null &&
				! site.is_deleted &&
				site.ID !== targetSiteId &&
				site.site_owner === currentUserId
		);
	}, [ isJetpack, fetchedSites, reduxSites, targetSiteId, currentUserId ] );

	return {
		eligibleSites,
		externalSites: isJetpack && fetchedSites ? eligibleSites : undefined,
		isLoadingSites,
		isErrorSites,
		refetchSites: refetch,
	};
}

type MigrateSubscribersModalState = 'selection' | 'confirmation';

const MigrateSubscribersModal = ( {
	isVisible,
	onClose,
	migrateSubscribersCallback,
}: {
	isVisible: boolean;
	onClose: () => void;
	migrateSubscribersCallback: ( selectedSourceSiteId: number ) => void;
} ) => {
	const translate = useTranslate();
	const targetSite = useSelector( getSelectedSite );
	const targetSiteId = useSelector( getSelectedSiteId );

	const [ sourceSiteId, setSourceSiteId ] = useState< number | undefined >();
	const targetSiteName = targetSite?.name || targetSite?.URL || '';

	const { eligibleSites, externalSites, isLoadingSites, isErrorSites, refetchSites } =
		useOtherOwnedSites( isVisible );

	const modalTitle = translate( 'Migrate subscribers to {{strong}}%(targetSiteName)s{{/strong}}', {
		args: { targetSiteName: targetSite?.name || targetSite?.URL || '' },
		components: { strong: <strong /> },
	} );

	const [ modalState, setModalState ] = useState< MigrateSubscribersModalState >( 'selection' );

	const selectedSourceSite =
		eligibleSites.find( ( site ) => site.ID === sourceSiteId ) ?? eligibleSites[ 0 ];
	const selectedSourceSiteId = selectedSourceSite?.ID;
	const selectedSourceSiteName = selectedSourceSite?.title || selectedSourceSite?.URL || '';

	const isWPCOMSite = useSelector( ( state ) => getIsSiteWPCOM( state, targetSiteId ) );

	if ( ! isVisible ) {
		return null;
	}

	const migrateSubscribersUrl = ! isWPCOMSite
		? 'https://jetpack.com/support/newsletter/import-subscribers/#migrate-subscribers-from-a-word-press-com-site'
		: 'https://wordpress.com/support/migrate-subscribers-from-another-site/';

	// Keep the link external on jetpack cloud.
	const supportPostId = ! isWPCOMSite ? null : 312690;

	const selectionRender = (
		<div className="migrate-subscribers-modal__content">
			<div className="migrate-subscribers-modal__form--container">
				<p className="migrate-subscribers-modal__form--disclaimer">
					{ translate(
						'This will migrate all of the subscribers from the site you select below to the current site "{{strong}}%(targetSiteName)s{{/strong}}".',
						{
							args: { targetSiteName },
							components: { strong: <strong /> },
						}
					) }
				</p>
				{ isErrorSites ? (
					<Notice
						className="migrate-subscribers-modal__error-notice"
						status="error"
						isDismissible={ false }
						actions={ [
							{
								label: translate( 'Try again' ),
								onClick: () => {
									refetchSites();
								},
							},
						] }
					>
						{ translate( 'We couldn’t load your sites.' ) }
					</Notice>
				) : (
					<>
						<label className="migrate-subscribers-modal__label">
							{ translate( 'Migrate from' ) }
						</label>
						<SitesDropdown
							key={ selectedSourceSiteId }
							isPlaceholder={ isLoadingSites }
							disabled={ isLoadingSites }
							selectedSiteId={ selectedSourceSiteId }
							onSiteSelect={ setSourceSiteId }
							sites={ externalSites }
							filter={ ( siteId: number ) => {
								return eligibleSites.some( ( site ) => site.ID === siteId );
							} }
						/>
					</>
				) }
				<p className="migrate-subscribers-modal__form--disclaimer">
					{ createInterpolateElement(
						translate( 'For more details, take a look at our <Button>support document</Button>.' ),
						{
							Button: (
								<InlineSupportLink
									supportLink={ localizeUrl( migrateSubscribersUrl ) }
									showIcon={ ! supportPostId }
									supportPostId={ supportPostId }
									onClick={ supportPostId && onClose }
								/>
							),
						}
					) }
				</p>
			</div>

			<NextButton
				type="submit"
				className="migrate-subscriber__form-submit-btn"
				disabled={ ! selectedSourceSiteId || isLoadingSites || isErrorSites }
				onClick={ () => {
					recordTracksEvent( 'calypso_subscribers_migrate_subscribers_confirmation' );
					setModalState( 'confirmation' );
				} }
			>
				{ translate( 'Migrate subscribers' ) }
			</NextButton>
		</div>
	);

	const confirmationRender = (
		<div className="migrate-subscribers-modal__content">
			<div className="migrate-subscribers-modal__form--container">
				<p className="migrate-subscribers-modal__form--disclaimer">
					{ translate(
						'This will {{strong}}move{{/strong}} all of the subscribers from {{strong}}%(selectedSourceSiteName)s{{/strong}} to {{strong}}%(targetSiteName)s{{/strong}}. Are you sure?',
						{
							args: { selectedSourceSiteName, targetSiteName },
							components: { strong: <strong /> },
						}
					) }
				</p>
			</div>

			<ButtonGroup>
				<ActionButtons>
					<BackButton
						className="migrate-subscriber__form-cancel-btn"
						onClick={ () => {
							recordTracksEvent( 'calypso_subscribers_migrate_subscribers_back_to_selection' );
							setModalState( 'selection' );
						} }
					>
						{ translate( 'Go back' ) }
					</BackButton>

					<NextButton
						type="submit"
						className="migrate-subscriber__form-submit-btn"
						disabled={ ! selectedSourceSiteId }
						onClick={ () => {
							setModalState( 'selection' );
							recordTracksEvent( 'calypso_subscribers_migrate_subscribers_start_migration', {
								source_site_id: sourceSiteId,
								target_site_id: targetSiteId,
							} );
							if ( selectedSourceSiteId && targetSiteId ) {
								migrateSubscribersCallback( selectedSourceSiteId );
							}
						} }
					>
						{ translate( 'Confirm subscriber move' ) }
					</NextButton>
				</ActionButtons>
			</ButtonGroup>
		</div>
	);

	return (
		<Modal
			title={ modalTitle as string }
			onRequestClose={ () => {
				recordTracksEvent( 'calypso_subscribers_migrate_subscribers_cancel' );
				//Setting a delay to prevent a flicker.
				setTimeout( setModalState, 50, 'selection' );
				onClose();
			} }
			overlayClassName="migrate-subscribers-modal"
		>
			{ modalState === 'selection' && selectionRender }
			{ modalState === 'confirmation' && confirmationRender }
		</Modal>
	);
};

export default MigrateSubscribersModal;
