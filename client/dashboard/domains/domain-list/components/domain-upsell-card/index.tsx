import { domainSuggestionsQuery, siteCurrentPlanQuery } from '@automattic/api-queries';
import { browserLocation } from '@automattic/calypso-url';
import { useQuery } from '@tanstack/react-query';
import { __experimentalText as Text } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { addQueryArgs } from '@wordpress/url';
import { useState } from 'react';
// eslint-disable-next-line no-restricted-imports
import { getDomainAndPlanUpsellUrl } from 'calypso/lib/domains';
import { getCurrentDashboard } from '../../../../app/routing';
import { Callout } from '../../../../components/callout';
import { TextBlur } from '../../../../components/text-blur';
import UpsellCTAButton from '../../../../components/upsell-cta-button';
import { dashboardLink, redirectToDashboardLink, wpcomLink } from '../../../../utils/link';
import { pickBestSuggestion } from './pick-best-suggestion';
import { DomainUpsellIllustraction } from './upsell-illustration';
import type { Site } from '@automattic/api-core';

/**
 * Returns true if the site requires a plan upgrade.
 */
const requiresPlanUpgrade = ( site: Site ) => {
	return site.plan?.is_free || site.plan?.billing_period === 'Monthly';
};

const useDomainSuggestion = ( site: Site ) => {
	const address = site.slug.split( '.' )[ 0 ];
	// Preview sites and many new sites have a random slug, so search for the title, unless it's the
	// address, a placeholder, or has no Latin letters or digits, which the domain search rejects.
	// A placeholder is stored in the creator's language, so check English and the viewer's.
	const name = site.name?.trim() ?? '';
	const placeholders = [ 'Site Title', 'My Site', __( 'Site Title' ), __( 'My Site' ) ];
	const isSearchableName =
		/[a-z0-9]/i.test( name.normalize( 'NFD' ) ) &&
		! [ site.slug, ...placeholders ].includes( name );
	const search = isSearchableName ? name : address;
	const { data: allDomainSuggestions, isLoading } = useQuery(
		domainSuggestionsQuery( search, {
			vendor: 'domain-upsell',
			include_wordpressdotcom: false,
		} )
	);

	return {
		address,
		search,
		isLoading,
		suggestedDomain: pickBestSuggestion( allDomainSuggestions, search ),
	};
};

const DomainUpsellCardContent = ( {
	site,
	title,
	description,
	noSuggestionDomainLabel,
	upsellCTAButtonText,
	upsellId,
}: {
	site: Site;
	title: string;
	description: string;
	noSuggestionDomainLabel: string;
	upsellCTAButtonText: string;
	upsellId: string;
} ) => {
	const [ isSubmitting, setIsSubmitting ] = useState( false );
	const { address, search, isLoading, suggestedDomain } = useDomainSuggestion( site );
	const { createErrorNotice } = useDispatch( noticesStore );

	// Keep a single <domain /> node mounted and vary only its text (loading
	// placeholder, the real suggestion, or neutral copy once the query resolves
	// without a trustworthy one) so we never add or remove a node across the
	// loading boundary, which would risk a Google Translate DOM crash.
	let domainLabel = noSuggestionDomainLabel;
	if ( isLoading ) {
		domainLabel = search;
	} else if ( suggestedDomain ) {
		domainLabel = suggestedDomain.domain_name;
	}

	const backUrl = redirectToDashboardLink( { supportBackport: true } );
	const chooseYourOwnUrl = wpcomLink(
		getDomainAndPlanUpsellUrl( {
			siteSlug: site.slug,
			backUrl,
			// Literal template to avoid pulling the dashboard router into tests.
			domainConnectionSetupUrl: dashboardLink( '/domains/%s/domain-connection-setup' ),
		} )
	);
	const handleUpsell = async () => {
		if ( suggestedDomain ) {
			setIsSubmitting( true );

			try {
				const { shoppingCartManagerClient } = await import(
					/* webpackChunkName: "async-load-shopping-cart" */ '../../../../app/shopping-cart'
				);
				await shoppingCartManagerClient.forCartKey( site.ID ).actions.replaceProductsInCart( [
					{
						product_slug: suggestedDomain?.product_slug ?? '',
						meta: suggestedDomain?.domain_name,
					},
				] );
			} catch ( error ) {
				createErrorNotice(
					( error as Error ).message || __( 'Failed to claim domain. Please try again.' ),
					{ type: 'snackbar' }
				);
				setIsSubmitting( false );
				return;
			}
		}

		if ( requiresPlanUpgrade( site ) ) {
			browserLocation.assign(
				wpcomLink(
					getDomainAndPlanUpsellUrl( {
						siteSlug: site.slug,
						backUrl,
						step: 'plans',
					} )
				)
			);
		} else if ( ! suggestedDomain ) {
			// Nothing to add to the cart, so send the user to pick a domain
			// instead of landing on an empty checkout.
			browserLocation.assign( chooseYourOwnUrl );
		} else {
			browserLocation.assign(
				addQueryArgs( wpcomLink( `/checkout/${ site.slug }` ), {
					cancel_to: backUrl,
					redirect_to: backUrl,
					dashboard: getCurrentDashboard(),
				} )
			);
		}
	};

	return (
		<Callout
			title={ title }
			titleAs="h2"
			description={
				<Text variant="muted">
					{ createInterpolateElement( description, {
						planName: <span>{ site.plan?.product_name_short ?? '' }</span>,
						domain: <TextBlur isBlurred={ isLoading }>{ domainLabel }</TextBlur>,
						link: (
							<UpsellCTAButton
								variant="link"
								href={ chooseYourOwnUrl }
								upsellId="site-overview-choose-your-own-domain"
								upsellFeatureId="domain"
							/>
						),
					} ) }
				</Text>
			}
			image={
				<DomainUpsellIllustraction
					title={ __( 'Responsive website design' ) }
					domain={ suggestedDomain?.domain_name }
					search={ address }
					isLoading={ isLoading }
				/>
			}
			imageVariant="full-bleed"
			actions={
				<UpsellCTAButton
					text={ upsellCTAButtonText }
					variant="primary"
					size="compact"
					upsellId={ upsellId }
					upsellFeatureId="domain"
					isBusy={ isSubmitting }
					onClick={ handleUpsell }
				/>
			}
		/>
	);
};

const DomainUpsellCard = ( { site }: { site: Site } ) => {
	const { data: sitePlan } = useQuery( siteCurrentPlanQuery( site.ID ) );
	if ( ! sitePlan ) {
		return null;
	}

	if ( sitePlan.has_domain_credit ) {
		return (
			<DomainUpsellCardContent
				site={ site }
				title={ __( 'Claim your free domain' ) }
				description={ __(
					'<domain /> is included free for one year with your paid plan. Claim this domain or <link>choose your own</link>.'
				) }
				noSuggestionDomainLabel={ __( 'A custom domain' ) }
				upsellId="site-overview-claim-this-domain"
				upsellCTAButtonText={ __( 'Claim this domain' ) }
			/>
		);
	}

	if ( site.plan?.is_free ) {
		return (
			<DomainUpsellCardContent
				site={ site }
				title={ __( 'The perfect domain awaits' ) }
				description={ __(
					'Upgrade to an annual paid plan to get <domain /> free for one year. You can also <link>choose your own domain name</link>.'
				) }
				noSuggestionDomainLabel={ __( 'a custom domain' ) }
				upsellId="site-overview-get-this-domain"
				upsellCTAButtonText={ __( 'Choose a plan' ) }
			/>
		);
	}

	if ( site.plan?.billing_period === 'Monthly' ) {
		return (
			<DomainUpsellCardContent
				site={ site }
				title={ __( 'The perfect domain awaits' ) }
				description={ __(
					'Switch your <planName /> plan to annual billing to get <domain /> free for one year. You can also <link>choose your own domain name</link>.'
				) }
				noSuggestionDomainLabel={ __( 'a custom domain' ) }
				upsellId="site-overview-get-this-domain"
				upsellCTAButtonText={ __( 'Switch to annual billing' ) }
			/>
		);
	}

	/**
	 * A site may have used their domain credit but detached the domain from the site (for whatever reason).
	 * In this case, we should show the domain upsell card.
	 */
	return (
		<DomainUpsellCardContent
			site={ site }
			title={ __( 'The perfect domain awaits' ) }
			description={ __(
				'<domain /> is a perfect domain for your site. Grab it now or <link>choose your own</link>.'
			) }
			noSuggestionDomainLabel={ __( 'The right name' ) }
			upsellId="site-overview-get-this-domain"
			upsellCTAButtonText={ __( 'Get this domain' ) }
		/>
	);
};

export default DomainUpsellCard;
