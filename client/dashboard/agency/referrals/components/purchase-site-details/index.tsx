import { localizeUrl } from '@automattic/i18n-utils';
import {
	__experimentalDropdownContentWrapper as DropdownContentWrapper,
	Button,
	Dropdown,
	Tooltip,
} from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { info } from '@wordpress/icons';
import { Badge, Link, Stack } from '@wordpress/ui';
import { useLocale } from '../../../../app/locale';
import RouterLinkButton from '../../../../components/router-link-button';
import { Text } from '../../../../components/text';
import { formatDate } from '../../../../utils/datetime';
import { urlToSlug } from '../../../../utils/url';
import { crossoverLinkProps } from '../../../crossover/utils/store';
import { findAgencyProduct } from '../../utils/product-name';
import { isCancelledButActive } from '../../utils/purchase-placement';
import { getPurchaseStatus } from '../../utils/purchase-status';
import type { AgencyProduct, ReferralPurchase } from '@automattic/api-core';

import './style.scss';

const CANCELLATION_SUPPORT_URL =
	'https://wordpress.com/support/manage-purchases/cancel-a-purchase/';

function CancellationInfo( { expiry }: { expiry?: string } ) {
	const locale = useLocale();

	const expiryDate = expiry ? formatDate( new Date( expiry ), locale, { dateStyle: 'long' } ) : '';

	return (
		<Dropdown
			focusOnMount
			popoverProps={ { placement: 'bottom', offset: 8, shift: true, resize: false } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					size="small"
					icon={ info }
					iconSize={ 18 }
					aria-label={ __( 'More information about cancellation' ) }
					aria-expanded={ isOpen }
					onClick={ onToggle }
				/>
			) }
			renderContent={ () => (
				<DropdownContentWrapper paddingSize="none">
					<Stack direction="column" gap="md" className="referrals-cancellation-popover">
						<Text>
							{ createInterpolateElement(
								/* translators: <expiryDate /> is the date the product expires, e.g. "January 5, 2026". */
								__(
									'This product was cancelled, but it will remain active until <expiryDate />. After that, it will not renew.'
								),
								{ expiryDate: <b>{ expiryDate || __( 'N/A' ) }</b> }
							) }
						</Text>
						<Text>
							<Link openInNewTab href={ localizeUrl( CANCELLATION_SUPPORT_URL ) }>
								{ __( 'Learn more about cancelations' ) }
							</Link>
						</Text>
					</Stack>
				</DropdownContentWrapper>
			) }
		/>
	);
}

export default function PurchaseSiteDetails( {
	purchase,
	products,
}: {
	purchase: ReferralPurchase;
	products?: AgencyProduct[];
} ) {
	const licenseKey = purchase.license?.license_key ?? '';

	if ( licenseKey.startsWith( 'pressable-' ) ) {
		return (
			<Link openInNewTab { ...crossoverLinkProps( 'pressable' ) }>
				{ __( 'Manage in Pressable' ) }
			</Link>
		);
	}

	if ( purchase.site_assigned ) {
		const product = findAgencyProduct( purchase.product_id, products );
		if ( product?.slug.startsWith( 'pressable' ) ) {
			return <Badge intent="stable">{ __( 'Pressable' ) }</Badge>;
		}

		const siteSlug = urlToSlug( purchase.site_assigned );
		return (
			<RouterLinkButton variant="link" to="/sites/$siteSlug" params={ { siteSlug } }>
				{ siteSlug }
			</RouterLinkButton>
		);
	}

	const { status, type } = getPurchaseStatus( purchase );
	const badge = <Badge intent={ type }>{ status }</Badge>;

	let tooltip;
	if ( purchase.status === 'pending' ) {
		tooltip = licenseKey.startsWith( 'wpcom-hosting' )
			? __( 'When your client pays, you can initiate this site.' )
			: __( 'When your client pays, you can assign this product to a site.' );
	}

	return (
		<Stack gap="xs" align="center" justify="flex-start">
			{ tooltip ? <Tooltip text={ tooltip }>{ badge }</Tooltip> : badge }
			{ isCancelledButActive( purchase ) && (
				<CancellationInfo expiry={ purchase.subscription?.expiry } />
			) }
		</Stack>
	);
}
