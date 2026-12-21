import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { billingPurchasesRoute } from '../../../../app-dotcom/routes/me/billing/purchases/route';
import RouterLinkButton from '../../../../components/router-link-button';
import { getSubtitleForDisplay, isGiftedPlanPurchase } from '../../../../utils/purchase';
import { GiftPurchaseRecipient } from '../../../components/gift-purchase';
import type { Purchase, Site } from '@automattic/api-core';

import './style.scss';

export function PurchaseProduct( { purchase, site }: { purchase: Purchase; site?: Site } ) {
	if ( isGiftedPlanPurchase( purchase ) ) {
		return <GiftPurchaseRecipient purchase={ purchase } />;
	}

	if ( purchase.is_attached_to_holding_site ) {
		return null;
	}

	const productType = purchase.is_domain_registration ? null : getSubtitleForDisplay( purchase );

	if ( site ) {
		if ( productType && site.name && site.slug ) {
			const linkTitle =
				site.name === site.slug
					? __( 'View site' )
					: // translators: %(siteName)s: the name of the site
						sprintf( __( 'View %(siteName)s' ), { siteName: site.name } );
			const linkText = site.name === site.slug ? __( 'View site' ) : site.slug;
			return (
				<div>
					{ createInterpolateElement(
						sprintf(
							// translators: %(purchaseType)s: the product name. The string also contains the name of the site and the URL for the site e.g. Premium plan for Block Store (blockstore.com)
							__( '%(purchaseType)s for <siteName /> (<siteDomain />)' ),
							{
								purchaseType: productType,
							}
						),
						{
							siteName: (
								<RouterLinkButton
									className="billing-purchases__site-name"
									variant="link"
									to={ billingPurchasesRoute.fullPath }
									search={ { site: site.ID } }
									title={
										// translators: %(siteName)s: the name of the site
										sprintf( __( 'View active upgrades for %(siteName)s' ), {
											siteName: site.name,
										} )
									}
								>
									{ site.name }
								</RouterLinkButton>
							),
							siteDomain: (
								<Link
									openInNewTab
									className="billing-purchases__site-url"
									href={ 'https://' + site.slug }
									rel="noreferrer"
									title={ linkTitle }
								>
									{ linkText }
								</Link>
							),
						}
					) }
				</div>
			);
		}

		if ( productType && site.slug ) {
			return (
				<div>
					{ createInterpolateElement(
						// translators: <purchaseType />: the product name. The string also contains the URL of the site and a link to visit the site (e.g. "Premium plan for blockstore.com (view site)")
						__( '<purchaseType /> for <siteDomain /> (<viewSite />)' ),
						{
							purchaseType: <span>{ productType }</span>,
							siteDomain: (
								<RouterLinkButton
									className="billing-purchases__site-name"
									variant="link"
									to={ billingPurchasesRoute.fullPath }
									search={ { site: site.ID } }
									title={
										// translators: %(siteDomain)s: the domain of the site
										sprintf( __( 'View active upgrades for %(siteDomain)s' ), {
											siteDomain: site.slug,
										} )
									}
								>
									{ site.slug }
								</RouterLinkButton>
							),
							viewSite: (
								<Link
									openInNewTab
									className="billing-purchases__site-url"
									href={ 'https://' + site.slug }
									rel="noreferrer"
									title={ __( 'View site' ) }
								>
									{ __( 'View site' ) }
								</Link>
							),
						}
					) }
				</div>
			);
		}

		if ( site.name && site.slug ) {
			const linkTitle =
				site.name === site.slug
					? __( 'View site' )
					: // translators: %(siteName)s: the name of the site
						sprintf( __( 'View %(siteName)s' ), { siteName: site.name } );
			const linkText = site.name === site.slug ? __( 'View site' ) : site.slug;
			return (
				<div>
					{ createInterpolateElement(
						// translators: The string contains the name of the site, and the URL of the site e.g. for Block Store (blockstore.com)
						purchase.is_plan
							? __( 'Site plan for <siteName /> (<viewSite />)' )
							: __( 'for <siteName /> (<viewSite />)' ),
						{
							siteName: (
								<RouterLinkButton
									className="billing-purchases__site-name"
									variant="link"
									to={ billingPurchasesRoute.fullPath }
									search={ { site: site.ID } }
									title={
										// translators: %(siteName)s: the name of the site
										sprintf( __( 'View active upgrades for %(siteName)s' ), {
											siteName: site.name,
										} )
									}
								>
									{ site.name }
								</RouterLinkButton>
							),
							viewSite: (
								<Link
									openInNewTab
									className="billing-purchases__site-url"
									href={ 'https://' + site.slug }
									rel="noreferrer"
									title={ linkTitle }
								>
									{ linkText }
								</Link>
							),
						}
					) }
				</div>
			);
		}
	}

	if ( ! site && productType ) {
		return (
			<div>
				{ createInterpolateElement(
					sprintf(
						// translators: %(purchaseType)s: the product name, %(site)s: the site domain, followed by a link to view the site (e.g. "Premium plan for blockstore.com (view site)")
						__( '%(purchaseType)s for %(site)s (<viewSite />)' ),
						{
							purchaseType: productType,
							site: purchase.domain,
						}
					),
					{
						viewSite: (
							<Link
								openInNewTab
								className="billing-purchases__site-url"
								href={ 'https://' + purchase.domain }
								rel="noreferrer"
								title={ __( 'View site' ) }
							>
								{ __( 'View site' ) }
							</Link>
						),
					}
				) }
			</div>
		);
	}

	return productType;
}
