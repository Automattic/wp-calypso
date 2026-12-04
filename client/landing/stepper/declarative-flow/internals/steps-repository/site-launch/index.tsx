import { StepContainer } from '@automattic/onboarding';
import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { useEffect, useRef, useState } from '@wordpress/element';
import { useI18n } from '@wordpress/react-i18n';
import DocumentHead from 'calypso/components/data/document-head';
import FormattedHeader from 'calypso/components/formatted-header';
import Loading from 'calypso/components/loading';
import { useSite } from 'calypso/landing/stepper/hooks/use-site';
import { ONBOARD_STORE, SITE_STORE } from 'calypso/landing/stepper/stores';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { urlToSlug } from 'calypso/lib/url';
import { consumeSiteLaunchIntent } from './intent';
import type { Step } from '../../types';

const SiteLaunchStep: Step< {
	accepts: {
		title?: string;
		subtitle?: string;
	};
} > = function ( props ) {
	const { submit } = props.navigation;

	const { __ } = useI18n();

	const site = useSite();
	const { launchSite } = useDispatch( SITE_STORE );
	const { setPendingAction } = useDispatch( ONBOARD_STORE );
	const [ needsConfirmation, setNeedsConfirmation ] = useState( false );
	const hasDecided = useRef( false );

	const callLaunchSite = async () => {
		if ( site?.ID ) {
			setPendingAction( async () => {
				await launchSite( site.ID );
				await new Promise( ( res ) => setTimeout( res, 1000 ) );
				return { isLaunched: true, siteSlug: urlToSlug( site.URL ) };
			} );
			submit?.();
		}
	};

	useEffect( () => {
		if ( ! site?.ID || hasDecided.current ) {
			return;
		}
		hasDecided.current = true;
		if ( consumeSiteLaunchIntent( site.ID ) ) {
			callLaunchSite();
		} else {
			setNeedsConfirmation( true );
		}
	}, [ site?.ID ] );

	if ( needsConfirmation ) {
		return (
			<>
				<DocumentHead title={ __( 'Launch your site' ) } />
				<StepContainer
					shouldHideNavButtons
					stepName="site-launch-confirmation"
					formattedHeader={
						<FormattedHeader
							headerText={ __( 'Launch your site' ) }
							subHeaderText={ __( 'Your site will become public and visible to everyone.' ) }
						/>
					}
					stepContent={
						<HStack justify="center">
							<Button __next40pxDefaultSize variant="primary" onClick={ callLaunchSite }>
								{ __( 'Launch site' ) }
							</Button>
						</HStack>
					}
					recordTracksEvent={ recordTracksEvent }
				/>
			</>
		);
	}

	return (
		<>
			<DocumentHead title={ __( 'Processing' ) } />
			<StepContainer
				shouldHideNavButtons
				hideFormattedHeader
				stepName="processing-step"
				stepContent={ <Loading title={ __( 'Launching blog' ) } /> }
				recordTracksEvent={ recordTracksEvent }
			/>
		</>
	);
};

export default SiteLaunchStep;
