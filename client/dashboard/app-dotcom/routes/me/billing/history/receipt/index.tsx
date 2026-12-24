import { receiptQuery, userReceiptsQuery } from '@automattic/api-queries';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Button, Flex, __experimentalVStack as VStack } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { useIntlLocale } from '../../../../../../app/locale';
import ReceiptDetails from '../../../../../../billing/receipts/components/receipt-details';
import ReceiptLineItems from '../../../../../../billing/receipts/components/receipt-line-items';
import { mergeTaxIsForBusiness } from '../../../../../../billing/receipts/utils';
import { Card, CardBody } from '../../../../../../components/card';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import { Text } from '../../../../../../components/text';
import { billingHistoryReceiptRoute } from './route';
import type { Receipt } from '@automattic/api-core';

import './style.scss';

export default function BillingHistoryReceiptScreen() {
	const params = billingHistoryReceiptRoute.useParams();
	const receiptId = parseInt( params.receiptId );
	const { data: receipt } = useSuspenseQuery( receiptQuery( receiptId ) );
	const { data: receipts = [] } = useQuery( userReceiptsQuery() );
	const historyReceipt = receipts.find( ( item ) => String( item.id ) === String( receiptId ) );
	const displayReceipt: Receipt = {
		...historyReceipt,
		...receipt,
		tax_is_for_business: mergeTaxIsForBusiness(
			receipt.tax_is_for_business,
			historyReceipt?.tax_is_for_business
		),
		tax_state: receipt.tax_state || historyReceipt?.tax_state,
	};

	const locale = useIntlLocale();

	const handlePrint = () => {
		window.print();
	};

	const formattedDate = new Date( displayReceipt.date ).toLocaleDateString( locale, {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
	} );

	return (
		<PageLayout
			size="small"
			header={ <PageHeader title={ __( 'Receipt' ) } prefix={ <Breadcrumbs length={ 3 } /> } /> }
		>
			<Card>
				<CardBody>
					<Stack direction="column" gap="lg">
						<Stack gap="sm" align="center" justify="space-between">
							<Stack gap="lg" align="center" justify="flex-start">
								<img
									src={ displayReceipt.icon }
									alt={ displayReceipt.service }
									className="receipt-icon"
								/>
								<VStack spacing={ 0.5 } alignment="flex-start">
									<Text variant="heading-lg">{ displayReceipt.service }</Text>
									<Text variant="body-sm" tone="muted">
										{ displayReceipt.service_slug === 'memberships'
											? sprintf(
													/* translators: %s: organization name */
													__( 'Payment processed by %s' ),
													displayReceipt.org
												)
											: sprintf(
													/* translators: %s: organization name */
													__( 'by %s' ),
													displayReceipt.org
												) }
									</Text>
									{ displayReceipt.address && (
										<Text variant="body-sm" tone="muted">
											{ displayReceipt.address }
										</Text>
									) }
								</VStack>
							</Stack>
							<Text variant="body-sm" tone="muted" className="receipt-date">
								{ formattedDate }
							</Text>
						</Stack>
						<Stack direction="column" gap="xl">
							<ReceiptDetails receipt={ displayReceipt } />
							<ReceiptLineItems receipt={ displayReceipt } />
							<Flex gap={ 2 }>
								<Button variant="primary" onClick={ handlePrint }>
									{ __( 'Print Receipt' ) }
								</Button>
							</Flex>
						</Stack>
					</Stack>
				</CardBody>
			</Card>
		</PageLayout>
	);
}
