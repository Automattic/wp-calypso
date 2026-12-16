import { AutomatticLogo, GravatarTextLogo } from '@automattic/components';
import { checkoutTheme } from '@automattic/composite-checkout';
import { Step } from '@automattic/onboarding';
import { ThemeProvider } from '@emotion/react';
import { useViewportMatch } from '@wordpress/compose';
import clsx from 'clsx';
import A4ALogo from 'calypso/a8c-for-agencies/components/a4a-logo';
import studioAppLogo from 'calypso/assets/images/icons/studio-app-logo.svg';
import AkismetLogo from 'calypso/components/akismet-logo';
import JetpackLogo from 'calypso/components/jetpack-logo';
import PassportLogo from 'calypso/components/passport-logo';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { isStudioCheckoutPath } from 'calypso/lib/studio/checkout-urls';
import {
	AGENCY_CHECKOUT_PATH,
	getAllowedA4ADashboardUrl,
} from 'calypso/my-sites/checkout/agency-checkout/lib/agency-checkout-params';
import CalypsoCheckoutHostProvider from 'calypso/my-sites/checkout/calypso-checkout-host-provider';
import CalypsoShoppingCartProvider from 'calypso/my-sites/checkout/calypso-shopping-cart-provider';
import CheckoutQueryClientProvider from 'calypso/my-sites/checkout/checkout-query-client-provider';
import {
	LeaveCheckoutModal,
	useCheckoutLeaveModal,
} from 'calypso/my-sites/checkout/src/components/leave-checkout-modal';
import { useCheckoutHelpCenter } from 'calypso/my-sites/checkout/src/hooks/use-checkout-help-center';
import { resolvedRenewalDataStore } from 'calypso/my-sites/checkout/src/lib/checkout-stores';
import { useValueStore } from 'calypso/my-sites/checkout/src/lib/value-store';
import { useSelector } from 'calypso/state';
import { getSectionName } from 'calypso/state/ui/selectors';
import Masterbar from './masterbar';

interface Props {
	title: string;
	isJetpackNotAtomic?: boolean;
	previousPath?: string;
	siteSlug?: string;
	isLeavingAllowed?: boolean;
	shouldClearCartWhenLeaving?: boolean;
	loadHelpCenterIcon?: boolean;
	isGravatarDomain?: boolean;
}

const CheckoutMasterbar = ( {
	isJetpackNotAtomic,
	siteSlug,
	isLeavingAllowed,
	shouldClearCartWhenLeaving,
	loadHelpCenterIcon,
	isGravatarDomain,
}: Props ) => {
	const leaveModalProps = useCheckoutLeaveModal( { shouldClearCartWhenLeaving } );
	// The masterbar stays up on the pending and thank-you pages.
	const isCheckout = useSelector( getSectionName ) === 'checkout';
	const { helpCenterButtonCopy, helpCenterButtonLink, toggleHelpCenter } = useCheckoutHelpCenter( {
		isCheckout,
	} );
	const isMobileViewport = useViewportMatch( 'small', '<' );
	const resolvedRenewalData = useValueStore( resolvedRenewalDataStore );

	const getCheckoutType = () => {
		// A renewal by subscription ID alone doesn't name its brand in the URL,
		// so wait for the cart rather than show the wrong one.
		if ( window.location.pathname.startsWith( '/checkout/renew/' ) ) {
			if ( ! resolvedRenewalData ) {
				return 'pending';
			}
			if ( resolvedRenewalData.sitelessCheckoutType === 'akismet' ) {
				return 'akismet';
			}
			if ( resolvedRenewalData.sitelessCheckoutType === 'studio' ) {
				return 'studio';
			}
		}

		// Check the siteless brand paths first: they have no site, so the site
		// props describe whichever site was last selected, not this checkout.
		if ( window.location.pathname.startsWith( '/checkout/akismet' ) ) {
			return 'akismet';
		}

		if ( window.location.pathname.startsWith( '/checkout/agency' ) ) {
			return 'a4a';
		}

		if ( window.location.pathname.startsWith( '/checkout/passport' ) ) {
			return 'passport';
		}

		if ( isStudioCheckoutPath( window.location.pathname ) ) {
			return 'studio';
		}

		// Woo Hosted sites are supposed to default to WPcom colors, but without
		// a logo. We should update this once we have a better way to identify
		// Garden sites outside of the Hosting Dashboard.
		if ( isJetpackNotAtomic && siteSlug?.endsWith( '.commerce-garden.com' ) ) {
			return 'woo-hosted';
		}

		if ( window.location.pathname.startsWith( '/checkout/jetpack' ) || isJetpackNotAtomic ) {
			return 'jetpack';
		}

		if ( isGravatarDomain ) {
			return 'gravatar';
		}

		return 'wpcom';
	};
	const checkoutType = getCheckoutType();

	const showCloseButton =
		isLeavingAllowed &&
		( checkoutType === 'wpcom' ||
			checkoutType === 'gravatar' ||
			checkoutType === 'woo-hosted' ||
			checkoutType === 'studio' );

	// Optional step indicator. The redirecting flow may pass its position via the
	// `steps_current` / `steps_total` query params — checkout has no per-flow
	// knowledge, any flow can opt in. Mobile-only, matching the onboarding header.
	const searchParams = new URLSearchParams( window.location.search );
	const stepsCurrent = Number( searchParams.get( 'steps_current' ) );
	const stepsTotal = Number( searchParams.get( 'steps_total' ) );
	const stepCounter =
		isMobileViewport &&
		Number.isInteger( stepsCurrent ) &&
		stepsCurrent > 0 &&
		Number.isInteger( stepsTotal ) &&
		stepsTotal > 0 &&
		stepsCurrent <= stepsTotal
			? { current: stepsCurrent, total: stepsTotal }
			: null;

	// The checkout an agency reaches from its dashboard carries the dashboard's
	// logo and returns to the page the cart came from, with the cart kept, so it
	// bypasses the leave-checkout prompt. A client's referral checkout has no
	// dashboard to return to.
	const isAgencyCheckout = window.location.pathname.startsWith( AGENCY_CHECKOUT_PATH );
	const agencyBackUrl = isAgencyCheckout
		? getAllowedA4ADashboardUrl( searchParams.get( 'cancel_to' ) )
		: undefined;

	const agencyBackButton = agencyBackUrl && (
		<Step.BackButton
			href={ agencyBackUrl }
			enableTracksEvent={ false }
			onClick={ () => recordTracksEvent( 'calypso_a4a_marketplace_checkout_back_click' ) }
		/>
	);
	const leaveCheckoutButton = showCloseButton && (
		<Step.BackButton
			onClick={ leaveModalProps.clickClose }
			disabled={ leaveModalProps.isLeaveDisabled }
			accessibleWhenDisabled
		/>
	);

	const getBrandLogo = () => {
		if ( isAgencyCheckout ) {
			// The wordmark sits in the middle third of its viewBox, so this box
			// renders it at roughly the WordPress wordmark's height.
			return <AutomatticLogo width={ 183 } height={ 40 } />;
		}

		switch ( checkoutType ) {
			case 'jetpack':
				return <JetpackLogo className="masterbar__jetpack-wordmark" full size={ 24 } />;
			case 'akismet':
				return <AkismetLogo className="masterbar__akismet-wordmark" />;
			case 'passport':
				return <PassportLogo className="masterbar__passport-wordmark" />;
			case 'studio':
				return (
					<span className="masterbar__studio-logo">
						<img src={ studioAppLogo } alt="" width={ 24 } height={ 24 } />
						WordPress Studio
					</span>
				);
			case 'gravatar':
				return <GravatarTextLogo />;
			case 'a4a':
				return <A4ALogo full size={ 14 } />;
		}

		return undefined;
	};

	return (
		<Masterbar
			className={ clsx( 'masterbar--is-checkout', 'masterbar--is-checkout-redesign-v1', {
				'masterbar--is-wpcom': checkoutType === 'wpcom',
				'masterbar--is-jetpack': checkoutType === 'jetpack',
				'masterbar--is-akismet': checkoutType === 'akismet',
				'masterbar--is-a4a': checkoutType === 'a4a',
				'masterbar--is-passport': checkoutType === 'passport',
				'masterbar--is-studio': checkoutType === 'studio',
			} ) }
		>
			<Step.TopBar
				logo={ getBrandLogo() }
				hideLogo={ checkoutType === 'woo-hosted' || checkoutType === 'pending' }
				leftElement={ agencyBackButton || leaveCheckoutButton || undefined }
				rightElement={
					<>
						{ stepCounter && (
							<Step.StepCounter current={ stepCounter.current } total={ stepCounter.total } />
						) }
						{ loadHelpCenterIcon && (
							<span className="checkout-skip-button">
								{ helpCenterButtonCopy && <label>{ helpCenterButtonCopy }</label> }
								<Step.LinkButton onClick={ toggleHelpCenter }>
									{ helpCenterButtonLink }
								</Step.LinkButton>
							</span>
						) }
					</>
				}
			/>
			<LeaveCheckoutModal { ...leaveModalProps } />
		</Masterbar>
	);
};

/**
 * The masterbar renders outside checkout's tree, so it gets checkout's query
 * client explicitly: otherwise its checkout hooks read the site from Calypso's
 * client and fetch it a second time alongside checkout.
 */
export default function CheckoutMasterbarWrapper( props: Props ) {
	return (
		<CheckoutQueryClientProvider>
			<CalypsoShoppingCartProvider>
				<CalypsoCheckoutHostProvider canLeave siteSlug={ props.siteSlug }>
					<ThemeProvider theme={ checkoutTheme }>
						<CheckoutMasterbar { ...props } />
					</ThemeProvider>
				</CalypsoCheckoutHostProvider>
			</CalypsoShoppingCartProvider>
		</CheckoutQueryClientProvider>
	);
}
