import { userPreferenceOptimisticMutation, userPreferenceQuery } from '@automattic/api-queries';
import { Button } from '@automattic/components';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Modal } from '@wordpress/components';
import { getQueryArg } from '@wordpress/url';
import { useTranslate } from 'i18n-calypso';
import { useEffect } from 'react';
import JetpackLogo from 'calypso/components/jetpack-logo';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useCheckoutUser } from '../../hooks/use-checkout-host';
import { CheckIcon } from '../check-icon';

import './style.scss';

const preferenceName = 'agency-program-checkout-redirect-modal-dismissed';

interface Props {
	redirectTo?: string;
	productSourceFromUrl?: string;
}

export default function JetpackProRedirectModal( { redirectTo, productSourceFromUrl }: Props ) {
	const translate = useTranslate();
	const user = useCheckoutUser();
	const { mutate: setDismissed } = useMutation(
		userPreferenceOptimisticMutation( preferenceName )
	);

	// Function to set the preference to dismiss the modal and record the event.
	const dismissAndRecordEvent = () => {
		setDismissed( true );
		recordTracksEvent( 'jetpack_dashboard_agency_checkout_redirect_modal_dismiss' );
	};

	// Function to record the event when the user clicks on the redirect button.
	const recordRedirectEvent = () => {
		recordTracksEvent( 'jetpack_dashboard_agency_checkout_redirect_modal_redirect' );
	};

	// Features list of Jetpack Manage.
	const features = [
		translate( 'Up to 60% off our products and bundles.' ),
		translate( 'A recurring discount (not just for the first year).' ),
		translate( 'More flexible billing (only pay per day of use, billed monthly).' ),
		translate( 'Access to Jetpack Manage – manage all of your sites in one place.' ),
	];

	const redirectURLPage = getQueryArg( redirectTo ?? '', 'page' );

	const isAgencyPartner = user?.jetpack_partner_types?.includes( 'agency' ) ?? false;

	const isJetpackSource =
		productSourceFromUrl === 'jetpack-plans' ||
		redirectURLPage === 'my-jetpack' ||
		redirectURLPage === 'jetpack';

	const { data: isDismissed, isPending: isDismissedPending } = useQuery( {
		...userPreferenceQuery( preferenceName ),
		enabled: isAgencyPartner && isJetpackSource,
	} );

	// Show the banner only if the user is agency partner, has not dismissed the banner and
	// is coming from the Jetpack Plans page or Jetpack page in WP.com
	const isVisible = isAgencyPartner && isJetpackSource && ! isDismissedPending && ! isDismissed;

	useEffect( () => {
		if ( isVisible ) {
			recordTracksEvent( 'jetpack_dashboard_agency_checkout_redirect_modal_show' );
		}
	}, [ isVisible ] );

	if ( ! isVisible ) {
		return null;
	}

	return (
		<Modal onRequestClose={ dismissAndRecordEvent } title="" className="jetpack-pro-redirect-modal">
			<div className="jetpack-pro-redirect-modal__container">
				<div className="jetpack-pro-redirect-modal__top-header">
					<JetpackLogo size={ 22 } className="jetpack-pro-redirect-modal__logo" />
					{ translate( 'For Agencies & Pros' ) }
				</div>
				<div className="jetpack-pro-redirect-modal__content">
					<div className="jetpack-pro-redirect-modal__heading">
						{ translate( 'Get a recurring discount and more flexible billing' ) }
					</div>
					<p>
						{ translate(
							'As a Jetpack partner, by purchasing products through our Agency & Pro tools, you get:'
						) }
					</p>
					<ul className="jetpack-pro-redirect-modal__list">
						{ features.map( ( feature ) => {
							const id = feature.replace( /[^a-zA-Z0-9]/g, '' ).toLowerCase();
							return (
								<li key={ id }>
									<CheckIcon />
									{ feature }
								</li>
							);
						} ) }
					</ul>
				</div>
				<div className="jetpack-pro-redirect-modal__footer">
					<div className="jetpack-pro-redirect-modal__footer-buttons">
						<Button
							type="submit"
							primary
							href="https://cloud.jetpack.com/partner-portal/issue-license"
							onClick={ recordRedirectEvent }
						>
							{ translate( 'Unlock savings now' ) }
						</Button>
						<Button borderless onClick={ dismissAndRecordEvent }>
							{ translate( 'Continue with purchase here' ) }
						</Button>
					</div>
				</div>
			</div>
		</Modal>
	);
}
