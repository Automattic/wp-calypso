import { userSettingsQuery, stripeConfigurationQuery, queryClient } from '@automattic/api-queries';
import { StripeHookProvider, useStripe } from '@automattic/calypso-stripe';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useCallback } from 'react';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { PaymentMethodSelector } from '../../../../../../billing/payment-methods/components/payment-method-selector';
import { useCreateCreditCard } from '../../../../../../billing/payment-methods/hooks/use-create-credit-card';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import { billingPaymentMethodsRoute } from '../route';

function AddPaymentMethod() {
	const navigate = useNavigate();

	const { isStripeLoading, stripeLoadingError } = useStripe();

	const creditCardMethod = useCreateCreditCard( {
		isStripeLoading,
		stripeLoadingError,
		allowUseForAllSubscriptions: true,
		defaultToUseForAllSubscriptions: true,
	} );

	if ( stripeLoadingError || ( ! isStripeLoading && ! creditCardMethod ) ) {
		return (
			<PageLayout
				size="small"
				header={
					<PageHeader
						prefix={ <Breadcrumbs length={ 3 } /> }
						title={ __( 'Add payment method' ) }
					/>
				}
			>
				<Stack direction="column" gap="xl">
					{ __(
						'Sorry, an error occurred while loading the payment method form. Please refresh the page and try again.'
					) }
				</Stack>
			</PageLayout>
		);
	}

	if ( isStripeLoading || ! creditCardMethod ) {
		return (
			<PageLayout
				size="small"
				header={
					<PageHeader
						prefix={ <Breadcrumbs length={ 3 } /> }
						title={ __( 'Add payment method' ) }
					/>
				}
			>
				<Stack direction="column" gap="xl">
					{ __( 'Loading…' ) }
				</Stack>
			</PageLayout>
		);
	}

	const successCallback = () => {
		navigate( { to: billingPaymentMethodsRoute.to } );
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader prefix={ <Breadcrumbs length={ 3 } /> } title={ __( 'Add payment method' ) } />
			}
		>
			<Stack direction="column" gap="xl">
				<PaymentMethodSelector
					paymentMethods={ [ creditCardMethod ] }
					successCallback={ successCallback }
				/>
			</Stack>
		</PageLayout>
	);
}

export default function BillingPaymentMethodsAddScreen() {
	const { data: userSettings } = useQuery( userSettingsQuery() );
	const locale = userSettings?.language || 'en';

	const fetchStripeConfiguration = useCallback(
		( requestArgs?: { country?: string; payment_partner?: string } ) => {
			return queryClient.fetchQuery( stripeConfigurationQuery( requestArgs ) );
		},
		[]
	);

	return (
		<StripeHookProvider locale={ locale } fetchStripeConfiguration={ fetchStripeConfiguration }>
			<AddPaymentMethod />
		</StripeHookProvider>
	);
}
