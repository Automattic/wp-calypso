import { browserLocation } from '@automattic/calypso-url';
import { useLaunchpad } from '@automattic/launchpad';
import { StepContainer } from '@automattic/onboarding';
import { useSelect, useDispatch as useWPDispatch } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { useTranslate } from 'i18n-calypso';
import DocumentHead from 'calypso/components/data/document-head';
import FormattedHeader from 'calypso/components/formatted-header';
import { useSite } from 'calypso/landing/stepper/hooks/use-site';
import { useSiteIdParam } from 'calypso/landing/stepper/hooks/use-site-id-param';
import { useSiteSlugParam } from 'calypso/landing/stepper/hooks/use-site-slug-param';
import { SITE_STORE } from 'calypso/landing/stepper/stores';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { urlToSlug } from 'calypso/lib/url';
import { useSelector, useDispatch } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { successNotice } from 'calypso/state/notices/actions';
import { useQuery } from '../../../../hooks/use-query';
import StepContent from './step-content';
import { areLaunchpadTasksCompleted } from './task-helper';
import type { Step } from '../../types';

import './style.scss';

const Launchpad: Step = ( { navigation, flow } ) => {
	const translate = useTranslate();
	const almostReadyToLaunchText = translate( 'Almost ready to launch' );
	const verifiedParam = useQuery().get( 'verified' );
	const site = useSite();
	const siteIdParam = useSiteIdParam();
	const siteSlugParam = useSiteSlugParam();
	const siteSlug = urlToSlug( site?.URL ?? '' ) || siteSlugParam || '';
	const launchpadKey = String( siteIdParam || site?.ID || siteSlugParam || '' );
	const siteIntentOption = site?.options?.site_intent;
	const isSiteLaunched = site?.launch_status === 'launched' || false;
	const {
		isError: launchpadFetchError,
		data: { launchpad_screen: launchpadScreenOption, checklist: launchpadChecklist } = {},
	} = useLaunchpad( launchpadKey, siteIntentOption );

	const dispatch = useDispatch();
	const { saveSiteSettings } = useWPDispatch( SITE_STORE );
	const isLoggedIn = useSelector( isUserLoggedIn );

	const fetchingSiteError = useSelect(
		( select ) => select( SITE_STORE ).getFetchingSiteError(),
		[]
	);

	if ( ( ! siteSlugParam && ! siteIdParam ) || fetchingSiteError?.error || launchpadFetchError ) {
		browserLocation.replace( '/home' );
	}

	if ( ! isLoggedIn || launchpadScreenOption === 'off' || launchpadScreenOption === false ) {
		redirectToSiteHome( siteSlug, flow );
	}

	if ( areLaunchpadTasksCompleted( launchpadChecklist, isSiteLaunched ) ) {
		if ( site?.ID ) {
			saveSiteSettings( site.ID, { launchpad_screen: 'off' } );
		}
		redirectToSiteHome( siteSlug, flow );
	}

	function redirectToSiteHome( siteSlug: string | null, flow: string | null ) {
		recordTracksEvent( 'calypso_launchpad_redirect_to_home', { flow: flow } );
		// Query param is a guard to prevent infinite loops (#98122)
		browserLocation.replace( `/home/${ siteSlug }?from=full-launchpad` );
	}

	useEffect( () => {
		if ( verifiedParam ) {
			const message = translate( 'Email confirmed!' );
			dispatch(
				successNotice( message, {
					duration: 10000,
				} )
			);
		}
	}, [ verifiedParam, translate, dispatch ] );

	// Avoid screen flickering when redirecting to other paths
	if ( ! site?.options ) {
		return null;
	}

	if ( launchpadScreenOption === 'skipped' ) {
		window.location.assign( `/home/${ siteSlug }` );
		return null;
	}

	return (
		<>
			<DocumentHead title={ almostReadyToLaunchText } />
			<StepContainer
				stepName="launchpad"
				goNext={ navigation.goNext }
				isFullLayout
				skipLabelText={ translate( 'Skip for now' ) }
				skipButtonAlign="top"
				hideBack
				stepContent={
					<StepContent
						launchpadKey={ launchpadKey }
						siteSlug={ siteSlug }
						submit={ navigation.submit }
						goNext={ navigation.goNext }
						goToStep={ navigation.goToStep }
						flow={ flow }
					/>
				}
				formattedHeader={
					<FormattedHeader id="launchpad-header" headerText={ <>{ almostReadyToLaunchText }</> } />
				}
				recordTracksEvent={ recordTracksEvent }
			/>
		</>
	);
};

export default Launchpad;
