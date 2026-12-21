import { SETTING_PRIMARY_DOMAIN } from '@automattic/urls';
import { __experimentalText as Text } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Callout } from '../../../../components/callout';
import InlineSupportLink from '../../../../components/inline-support-link';
import { ThemedIllustration } from '../../../../components/themed-illustration';
import UpsellCTAButton from '../../../../components/upsell-cta-button';
import { wpcomLink } from '../../../../utils/link';
import illustrationDarkUrl from './upsell-nudge-illustration-dark.svg';
import illustrationUrl from './upsell-nudge-illustration.svg';

interface UpsellNudgeProps {
	domainName: string;
	domainSiteSlug: string;
}

export default function UpsellNudge( { domainName, domainSiteSlug }: UpsellNudgeProps ) {
	return (
		<Callout
			title={ sprintf(
				/* translators: %s is the domain name */
				__( 'This domain is being forwarded to %s' ),
				domainSiteSlug
			) }
			image={ <ThemedIllustration light={ illustrationUrl } dark={ illustrationDarkUrl } /> }
			variant="highlight"
			description={
				<Text as="p">
					{ createInterpolateElement(
						__(
							'Upgrade to a paid plan to make <domain /> the primary address that your visitors see when they visit your site.<br /><learnMoreLink />'
						),
						{
							br: <br />,
							domain: <strong>{ domainName }</strong>,
							learnMoreLink: <InlineSupportLink supportLink={ SETTING_PRIMARY_DOMAIN } />,
						}
					) }
				</Text>
			}
			actions={
				<UpsellCTAButton
					text={ __( 'Upgrade plan' ) }
					upsellId="domain-nameservers-primary-domain"
					upsellFeatureId="domain"
					variant="primary"
					href={ wpcomLink( `/checkout/${ domainSiteSlug }/business` ) }
				/>
			}
		/>
	);
}
