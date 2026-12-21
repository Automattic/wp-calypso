import { siteAgencyBlogQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __experimentalText as Text } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { MetadataList, MetadataItem } from '../../../components/metadata-list';
import RouterLink from '../../../components/router-link';
import { isSelfHostedJetpackConnected, isSimple } from '../../../utils/site-types';
import { getSiteDisplayUrl } from '../../../utils/site-url';
import { PHPVersion } from '../../php-version/components/php-version-field';
import { canViewPHPVersion } from '../../php-version/utils';
import { getSiteProviderName, DEFAULT_PROVIDER_NAME } from '../../utils/provider';
import { getFormattedWordPressVersion } from '../../wordpress-version/utils';
import type { Site } from '@automattic/api-core';

const HostingProvider = ( { site }: { site: Site } ) => {
	const { data: agencyBlog, isLoading: isLoadingAgencyBlog } = useQuery( {
		...siteAgencyBlogQuery( site.ID ),
		enabled: site.is_wpcom_atomic,
	} );

	if ( isLoadingAgencyBlog ) {
		return null;
	}

	if ( agencyBlog ) {
		return <Text variant="muted">{ __( 'Managed by Automattic for Agencies' ) }</Text>;
	}

	const providerName = getSiteProviderName( site );
	if ( ! providerName && isSelfHostedJetpackConnected( site ) ) {
		return <Text variant="muted">{ __( 'Connected via Jetpack' ) }</Text>;
	}

	return (
		<Text variant="muted">
			{ sprintf(
				/* translators: %s: the hosting provider, e.g.: WordPress.com */
				__( 'Hosted on %s' ),
				providerName ?? DEFAULT_PROVIDER_NAME
			) }
		</Text>
	);
};

const SiteOverviewFields = ( { site }: { site: Site } ) => {
	const wpVersion = getFormattedWordPressVersion( site );
	const hasSiteRedirect = site.options?.is_redirect;

	const fields: React.ReactElement[] = [];

	if ( hasSiteRedirect ) {
		fields.push(
			<MetadataItem key="redirect">
				<Text variant="muted">
					{ createInterpolateElement(
						/* translators: link: the URL this site is redirected to, e.g.: http://example.com */
						__( 'Redirects to <link />' ),
						{
							link: (
								<Link openInNewTab href={ site.URL } style={ { overflowWrap: 'anywhere' } }>
									{ getSiteDisplayUrl( site ) }
								</Link>
							),
						}
					) }
				</Text>
			</MetadataItem>
		);
	}

	if ( wpVersion && ! site.__inaccessible_jetpack_error ) {
		fields.push(
			<MetadataItem key="wp-version" title={ __( 'WordPress' ) }>
				{ isSelfHostedJetpackConnected( site ) ? (
					<Text variant="muted">{ wpVersion }</Text>
				) : (
					<RouterLink to={ `/sites/${ site.slug }/settings/wordpress` }>{ wpVersion }</RouterLink>
				) }
			</MetadataItem>
		);
	}

	if ( canViewPHPVersion( site ) && ! site.__inaccessible_jetpack_error ) {
		fields.push(
			<MetadataItem key="php" title={ __( 'PHP' ) }>
				{ isSimple( site ) ? (
					<Text variant="muted">
						<PHPVersion site={ site } />
					</Text>
				) : (
					<RouterLink to={ `/sites/${ site.slug }/settings/php` }>
						<PHPVersion site={ site } />
					</RouterLink>
				) }
			</MetadataItem>
		);
	}

	fields.push(
		<MetadataItem key="hosting">
			<HostingProvider site={ site } />
		</MetadataItem>
	);

	return <MetadataList>{ fields }</MetadataList>;
};

export default SiteOverviewFields;
