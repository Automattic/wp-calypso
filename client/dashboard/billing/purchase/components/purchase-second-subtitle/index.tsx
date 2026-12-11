import { DomainProductSlugs, WPCOM_DIFM_LITE } from '@automattic/api-core';
import { __experimentalText as Text } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { isGoogleWorkspace, isTitanMail } from '../../../../utils/purchase';
import BBEPurchaseDescription from './bbe-purchase-description';
import type { Purchase } from '@automattic/api-core';

export function PurchaseSecondSubtitle( { purchase }: { purchase: Purchase } ) {
	if ( purchase.is_domain ) {
		return null;
	}

	if ( purchase.product_slug === DomainProductSlugs.TRANSFER_IN ) {
		return (
			<Text variant="muted">
				{ __(
					'Transfers an existing domain from another provider to WordPress.com, helping you manage your site and domain in one place.'
				) }
			</Text>
		);
	}

	if ( isGoogleWorkspace( purchase ) || isTitanMail( purchase ) ) {
		const description = isTitanMail( purchase )
			? __(
					'Integrated email solution with powerful features. Manage your email and more on any device.'
				)
			: __(
					'Business email with Gmail. Includes other collaboration and productivity tools from Google.'
				);

		if ( purchase.renewal_price_tier_usage_quantity ) {
			return (
				<Text variant="muted">
					{ description }{ ' ' }
					{ sprintf(
						// translators: %(numberOfMailboxes)d is a number of mailboxes and %(domain)s is a domain name
						_n(
							'This purchase is for %(numberOfMailboxes)d mailbox for the domain %(domain)s.',
							'This purchase is for %(numberOfMailboxes)d mailboxes for the domain %(domain)s.',
							purchase.renewal_price_tier_usage_quantity
						),
						{
							numberOfMailboxes: purchase.renewal_price_tier_usage_quantity,
							domain: purchase.meta ?? '',
						}
					) }
				</Text>
			);
		}
		return description;
	}

	if ( purchase.product_slug === WPCOM_DIFM_LITE ) {
		return <BBEPurchaseDescription purchase={ purchase } />;
	}
	return null;
}
