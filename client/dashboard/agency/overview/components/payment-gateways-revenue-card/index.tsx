import { formatCurrency, formatNumber } from '@automattic/number-formatters';
import { __experimentalHeading as Heading } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import { ButtonStack } from '../../../../components/button-stack';
import { Callout } from '../../../../components/callout';
import { Card, CardBody } from '../../../../components/card';
import { Text } from '../../../../components/text';
import { TextBlur } from '../../../../components/text-blur';
import { usePaymentGatewaysData } from '../../../payment-gateways/hooks/use-payment-gateways-data';
import { getCombinedEarnings } from '../../../payment-gateways/utils/earnings';
import OverviewLinkButton from '../overview-link-button';
import StatList from '../stat-list';
import WooPaymentsIllustration from '../woopayments-revenue-card/woopayments-illustration';
import type { RecordTracksEvent } from '../../../tiers/types';

interface PaymentGatewaysRevenueCardProps {
	agencyId: number;
	locked?: boolean;
	lockedNote?: string;
	href: string;
	shouldUseRouterLink?: boolean;
	recordTracksEvent?: RecordTracksEvent;
}

/** What WooPayments and Stripe earn the agency together. */
export default function PaymentGatewaysRevenueCard( {
	agencyId,
	locked,
	lockedNote,
	href,
	shouldUseRouterLink,
	recordTracksEvent,
}: PaymentGatewaysRevenueCardProps ) {
	const { sites, connectedGateways, earnings, isLoading, isLoadingEarnings } =
		usePaymentGatewaysData( locked ? 0 : agencyId );

	if ( locked || ( ! isLoading && sites.length === 0 ) ) {
		return (
			<Callout
				title={ __( 'Payment gateway revenue' ) }
				titleAs="h2"
				image={ <WooPaymentsIllustration title={ __( 'A client store taking payments' ) } /> }
				imageVariant="full-bleed"
				description={
					<Stack direction="column" gap="sm">
						<Text tone="muted">
							{ __(
								'Earn a share of Total Payments Volume when your clients use WooPayments or Stripe — automatically, with no ongoing management.'
							) }
						</Text>
						{ lockedNote && (
							<Stack gap="sm" align="center" justify="flex-start">
								<Badge intent="draft">{ lockedNote }</Badge>
							</Stack>
						) }
					</Stack>
				}
				actions={
					locked ? undefined : (
						<ButtonStack justify="flex-start">
							<OverviewLinkButton
								size="compact"
								variant="secondary"
								href={ href }
								shouldUseRouterLink={ shouldUseRouterLink }
								onClick={ () =>
									recordTracksEvent?.( 'calypso_a4a_overview_payment_gateways_connect_store_click' )
								}
							>
								{ __( 'Connect a client store' ) }
							</OverviewLinkButton>
						</ButtonStack>
					)
				}
			/>
		);
	}

	const isBlurred = isLoading || isLoadingEarnings;
	const { currentQuarter } = getCombinedEarnings( earnings );
	const totalProcessed = connectedGateways.reduce(
		( total, id ) => total + ( earnings[ id ]?.data?.total?.tpv ?? 0 ),
		0
	);
	const storeCount = new Set( sites.map( ( { blogId } ) => blogId ) ).size;

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<Heading level={ 2 } size={ 15 } weight={ 500 } lineHeight="20px">
						{ __( 'Payment gateway revenue' ) }
					</Heading>
					<Stack gap="sm" align="baseline" justify="flex-start">
						<Text variant="heading-xl">
							<TextBlur isBlurred={ isBlurred } length={ 6 }>
								{ formatCurrency( currentQuarter, 'USD' ) }
							</TextBlur>
						</Text>
						<Text variant="body-sm" tone="success">
							{ __( 'estimated this quarter' ) }
						</Text>
					</Stack>
					<StatList
						isLoading={ isBlurred }
						stats={ [
							{ label: __( 'Active stores' ), value: formatNumber( storeCount ) },
							{ label: __( 'Total processed' ), value: formatCurrency( totalProcessed, 'USD' ) },
							{
								label: __( 'Avg. per store' ),
								value: formatCurrency( storeCount > 0 ? totalProcessed / storeCount : 0, 'USD' ),
							},
						] }
					/>
					<ButtonStack justify="flex-start">
						<OverviewLinkButton
							size="compact"
							variant="secondary"
							href={ href }
							shouldUseRouterLink={ shouldUseRouterLink }
							onClick={ () =>
								recordTracksEvent?.( 'calypso_a4a_overview_payment_gateways_view_details_click' )
							}
						>
							{ __( 'View payment gateways' ) }
						</OverviewLinkButton>
					</ButtonStack>
				</Stack>
			</CardBody>
		</Card>
	);
}
