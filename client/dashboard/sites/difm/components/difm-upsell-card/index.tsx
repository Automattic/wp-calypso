import { siteAgencyBlogQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __experimentalText as Text } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Callout } from '../../../../components/callout';
import RouterLinkButton from '../../../../components/router-link-button';
import { ThemedIllustration } from '../../../../components/themed-illustration';
import illustrationDarkUrl from '../../../ai-tools/images/upsell-illustration-dark.svg';
import illustrationUrl from '../../../ai-tools/images/upsell-illustration.svg';
import type { Site } from '@automattic/api-core';

const FOUR_DAYS_IN_MILLISECONDS = 4 * 24 * 60 * 60 * 1000;

export default function DIFMUpsellCard( { site }: { site: Site } ) {
	const { data: agencyBlog, isLoading: isAgencyLoading } = useQuery( {
		...siteAgencyBlogQuery( site.ID ),
		enabled: site.is_wpcom_atomic,
	} );

	if ( site.launch_status !== 'unlaunched' ) {
		return null;
	}

	if ( isAgencyLoading || agencyBlog || site.is_a4a_dev_site ) {
		return null;
	}

	if ( ! site.options?.created_at ) {
		return null;
	}

	const siteCreatedAt = Date.parse( site.options.created_at );
	if ( Date.now() - siteCreatedAt < FOUR_DAYS_IN_MILLISECONDS ) {
		return null;
	}

	return (
		<Callout
			title={ __( 'Build your site with your AI agent' ) }
			titleAs="h2"
			description={
				<Text variant="muted">
					{ __(
						'Connect Claude, ChatGPT, or another AI agent to your site and let it help you write content, design pages, and get ready to launch.'
					) }
				</Text>
			}
			image={ <ThemedIllustration light={ illustrationUrl } dark={ illustrationDarkUrl } /> }
			imageVariant="full-bleed"
			actions={
				<RouterLinkButton
					to={ `/sites/${ site.slug }/settings/ai-tools/setup` }
					variant="secondary"
				>
					{ __( 'Connect an agent' ) }
				</RouterLinkButton>
			}
		/>
	);
}
