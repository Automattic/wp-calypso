import { Domain } from '@automattic/api-core';
import { domainInboundTransferStatusQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Icon } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { drafts, layout } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { siteOverviewRoute } from '../../../../app-dotcom/routes/sites/site/route';
import Notice from '../../../../components/notice';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import { Text } from '../../../../components/text';
import { InboundTransferStep } from './transfer-step';

export const InboundTransferInProgress = ( { domain }: { domain: Domain } ) => {
	const { data: domainInboundTransferStatus } = useQuery(
		domainInboundTransferStatusQuery( domain.domain )
	);
	const { domain: domainName, site_slug: siteSlug } = domain;

	return (
		<InboundTransferStep
			icon={ <Icon size={ 24 } icon={ drafts } /> }
			title={ domainName }
			badge={ <Badge intent="low">{ __( 'In progress' ) }</Badge> }
			subtitle={ __( 'Estimated: 5–7 days' ) }
			progress={ { currentStep: 2, color: 'var(--wp-admin-theme-color)' } }
			domain={ domain }
		>
			<Stack direction="column" gap="2xl">
				<Notice>
					{ __(
						'Domain name transfers typically take 5–7 days. We’ll email you when it’s ready.'
					) }
				</Notice>
				<Stack direction="column" gap="lg">
					<Text size="large" weight={ 500 }>
						{ __( 'Transfer in progress' ) }
					</Text>
					<Text>
						{ sprintf(
							// translators: %(domainName)s is the domain name, %(registrar)s is the domain name provider
							__(
								'%(domainName)s is on its way. You may be able to speed up the transfer by approving the email %(registrar)s sent you. Besides that, there’s nothing you need to do—we’ll email you when it’s complete.'
							),
							{
								domainName,
								registrar:
									domainInboundTransferStatus?.registrar ?? __( 'your domain name provider' ),
							}
						) }
					</Text>
				</Stack>
				<Stack direction="column" gap="lg">
					<Text size="medium" weight={ 500 }>
						{ __( 'While you wait' ) }
					</Text>
					<RouterLinkSummaryButton
						to={ siteOverviewRoute.fullPath }
						params={ { siteSlug } }
						title={ __( 'Customize your site' ) }
						description={ __(
							'While your domain name is connecting, you can still work on your site.'
						) }
						decoration={ <Icon icon={ layout } /> }
					/>
				</Stack>
			</Stack>
		</InboundTransferStep>
	);
};
