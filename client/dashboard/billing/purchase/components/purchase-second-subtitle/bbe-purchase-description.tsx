import { WPCOM_DIFM_LITE } from '@automattic/api-core';
import { siteDifmWebsiteContentQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { createInterpolateElement } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { wpcomLink } from '../../../../utils/link';
import type { Purchase } from '@automattic/api-core';

export default function BBEPurchaseDescription( { purchase }: { purchase: Purchase } ) {
	const { data: isSubmitted } = useQuery( {
		...siteDifmWebsiteContentQuery( purchase.blog_id ),
		select: ( data ) => data.is_website_content_submitted,
	} );
	if ( purchase.product_slug !== WPCOM_DIFM_LITE ) {
		return null;
	}
	if ( ! purchase.site_slug ) {
		return null;
	}
	if ( purchase.price_tier_list.length === 0 || ! purchase.renewal_price_tier_usage_quantity ) {
		return null;
	}

	const [ tier0 ] = purchase.price_tier_list;
	if ( ! tier0.maximum_units ) {
		return null;
	}
	const extraPageCount = purchase.renewal_price_tier_usage_quantity - tier0.maximum_units;

	const BBESupportLink = (
		<Link
			href={ `mailto:services+express@wordpress.com?subject=${ encodeURIComponent(
				`I have a question about my project: ${ purchase.site_slug }`
			) }` }
		>
			{ __( 'Contact us' ) }
		</Link>
	);

	return (
		<div>
			<div>
				{ /* Wrap in span; avoids a Google Translate DOM crash (react/react#11538) */ }
				<span>
					{ tier0.maximum_units === 1
						? __( 'A professionally built single page website in 4 business days or less.' )
						: sprintf(
								// translators: numberOfIncludedPages is a number of pages
								__(
									'A professionally built %(numberOfIncludedPages)s-page website in 4 business days or less.'
								),
								{
									numberOfIncludedPages: String( tier0.maximum_units ),
								}
							) }
				</span>{ ' ' }
				{ /* Wrap in span; avoids a Google Translate DOM crash (react/react#11538) */ }
				<span>
					{ extraPageCount > 0 &&
						sprintf(
							// translators: %(numberOfPages)d is a number of pages
							_n(
								'This purchase includes %(numberOfPages)d extra page.',
								'This purchase includes %(numberOfPages)d extra pages.',
								extraPageCount ?? 0
							),
							{
								numberOfPages: extraPageCount,
							}
						) }
				</span>
			</div>
			<div>
				{ isSubmitted
					? createInterpolateElement(
							// translators: ContactUs is a link to send an email to support
							__( '<ContactUs /> with any questions or inquiries about your project.' ),
							{
								ContactUs: BBESupportLink,
							}
						)
					: createInterpolateElement(
							// translators: ContactUs is a link to send an email to support and SubmitContent is a link to the signup flow for site creation
							__(
								'<SubmitContent /> for your website build or <ContactUs /> with any questions about your project.'
							),
							{
								SubmitContent: (
									<Link
										href={ wpcomLink(
											`/start/site-content-collection/website-content?siteSlug=${ purchase.site_slug }`
										) }
									>
										{ __( 'Submit content' ) }
									</Link>
								),
								ContactUs: BBESupportLink,
							}
						) }
			</div>
		</div>
	);
}
