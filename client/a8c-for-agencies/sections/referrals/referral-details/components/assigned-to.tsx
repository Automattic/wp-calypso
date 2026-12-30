import { Button, Gridicon } from '@automattic/components';
import { localizeUrl } from '@automattic/i18n-utils';
import { useMobileBreakpoint } from '@automattic/viewport-react';
import { ExternalLink, Tooltip } from '@wordpress/components';
import { Badge } from '@wordpress/ui';
import { useTranslate } from 'i18n-calypso';
import { useState, useRef, useEffect, ComponentProps } from 'react';
import InfoModal from 'calypso/a8c-for-agencies/components/a4a-info-modal';
import A4APopover from 'calypso/a8c-for-agencies/components/a4a-popover';
import A4APopoverTrigger from 'calypso/a8c-for-agencies/components/a4a-popover/trigger';
import { A4A_SITES_LINK_NEEDS_SETUP } from 'calypso/a8c-for-agencies/components/sidebar-menu/lib/constants';
import { REFERRAL_ID_QUERY_PARAM_KEY } from 'calypso/a8c-for-agencies/constants';
import { useSubscriptionDetails } from 'calypso/a8c-for-agencies/hooks/use-subscription-details';
import { isWPCOMHostingProduct } from 'calypso/a8c-for-agencies/sections/marketplace/lib/hosting';
import { addQueryArgs, urlToSlug } from 'calypso/lib/url';
import { ReferralPurchase } from '../../types';
import type { APIProductFamilyProduct } from 'calypso/a8c-for-agencies/types/products';

type Props = {
	referralId: number;
	purchase: ReferralPurchase;
	isFetching: boolean;
	handleAssignToSite: ( redirectUrl: string ) => void;
	data?: APIProductFamilyProduct[];
};

type BadgeIntent = NonNullable< ComponentProps< typeof Badge >[ 'intent' ] >;

function getPurchaseStatus(
	purchase: ReferralPurchase,
	translate: ReturnType< typeof useTranslate >
): [ BadgeIntent, string ] {
	if ( purchase.status === 'active' ) {
		if ( purchase.site_assigned ) {
			return [ 'stable', translate( 'Assigned' ) ];
		}
		return [ 'medium', translate( 'Unassigned' ) ];
	}

	if ( purchase.status === 'canceled' ) {
		return [ 'informational', translate( 'Canceled' ) ];
	}

	if ( purchase.status === 'error' ) {
		return [ 'high', translate( 'Error' ) ];
	}

	return [ 'medium', translate( 'Awaiting payment' ) ];
}

const AssignedTo = ( { referralId, purchase, handleAssignToSite, data, isFetching }: Props ) => {
	const translate = useTranslate();
	const isMobile = useMobileBreakpoint();
	const product = data?.find( ( product ) => product.product_id === purchase.product_id );
	const isPressable = product?.slug.startsWith( 'pressable' );
	const licenseKey = purchase.license?.license_key || '';
	const isWPCOMLicense = isWPCOMHostingProduct( licenseKey );
	const redirectUrl =
		purchase.license &&
		( isWPCOMLicense
			? addQueryArgs( { license_key: licenseKey }, A4A_SITES_LINK_NEEDS_SETUP )
			: addQueryArgs(
					{ key: licenseKey, [ REFERRAL_ID_QUERY_PARAM_KEY ]: referralId },
					'/marketplace/assign-license'
				) );

	const showAssignButton = purchase.status === 'active' && redirectUrl;
	const [ statusType, statusText ] = getPurchaseStatus( purchase, translate );
	const { expiryDate, isFetchingProductInfo } = useSubscriptionDetails( purchase );
	const [ showPopover, setShowPopover ] = useState( false );

	const wrapperRef = useRef< HTMLSpanElement | null >( null );
	const popoverContentRef = useRef< HTMLDivElement >( null );

	useEffect( () => {
		if ( showPopover && popoverContentRef.current ) {
			popoverContentRef.current.focus();
		}
	}, [ showPopover ] );

	if ( purchase.site_assigned ) {
		return isPressable ? (
			<Badge intent="stable">{ translate( 'Pressable' ) }</Badge>
		) : (
			<Button
				className="referrals-purchases__assign-button"
				borderless
				href={ `/sites/overview/${ urlToSlug( purchase.site_assigned ) }` }
			>
				{ urlToSlug( purchase.site_assigned ) }
			</Button>
		);
	}

	let tooltip = '';

	let cancellationInfo = null;

	// If the purchase has a subscription, get details and check the status.
	const subscription = purchase?.subscription;

	if ( subscription && subscription.status === 'active' && ! subscription.is_auto_renew_enabled ) {
		// If the subscription is still active but auto-renew is disabled, show the expiration info.
		cancellationInfo = (
			<>
				<p>
					{ translate(
						'This product was cancelled, but it will remain active until {{b}}%(expiryDate)s{{/b}}. After that, it will not renew.',
						{
							args: {
								expiryDate: isFetchingProductInfo ? '...' : expiryDate || 'N/A',
							},
							components: {
								b: <b />,
							},
							comment: '%(expiryDate)s is the date when the product will expire.',
						}
					) }
				</p>
				<p>
					{ translate( '{{link}}Learn more about cancelations{{/link}}', {
						components: {
							link: (
								<ExternalLink
									href={ localizeUrl(
										'https://wordpress.com/support/manage-purchases/cancel-a-purchase/'
									) }
									children={ null }
								/>
							),
						},
					} ) }
				</p>
			</>
		);
	}

	const isAwaitingPayment = purchase.status === 'pending';

	if ( isAwaitingPayment ) {
		tooltip = isWPCOMLicense
			? translate( 'When your client pays, you can initiate this site.' )
			: translate( 'When your client pays, you can assign this product to a site.' );
	}

	return (
		<div className="badge-assigned-to">
			{ tooltip ? (
				<Tooltip text={ tooltip }>
					<Badge intent={ statusType }>{ statusText }</Badge>
				</Tooltip>
			) : (
				<Badge intent={ statusType }>{ statusText }</Badge>
			) }
			{ cancellationInfo && (
				<A4APopoverTrigger
					className="status-card__info-icon"
					aria-label={ translate( 'More information about cancellation' ) }
					ref={ wrapperRef }
					onActivate={ () => setShowPopover( ( prev ) => ! prev ) }
				>
					<Gridicon icon="info-outline" size={ 18 } />
				</A4APopoverTrigger>
			) }
			{ cancellationInfo &&
				showPopover &&
				( isMobile ? (
					<InfoModal title="" onClose={ () => setShowPopover( false ) }>
						{ cancellationInfo }
					</InfoModal>
				) : (
					<A4APopover
						title=""
						wrapperRef={ wrapperRef }
						offset={ 8 }
						onFocusOutside={ () => {
							// The trigger closes the popover itself.
							if ( ! wrapperRef.current?.contains( document.activeElement ) ) {
								setShowPopover( false );
							}
						} }
					>
						<div tabIndex={ -1 } ref={ popoverContentRef }>
							{ cancellationInfo }
						</div>
					</A4APopover>
				) ) }
			{ showAssignButton && (
				<Button
					disabled={ isFetching }
					className="referrals-purchases__assign-button"
					borderless
					onClick={ () => handleAssignToSite( redirectUrl ) }
				>
					{ isWPCOMLicense ? translate( 'Create site' ) : translate( 'Assign to site' ) }
				</Button>
			) }
		</div>
	);
};

export default AssignedTo;
