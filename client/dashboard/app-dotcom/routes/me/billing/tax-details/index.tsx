import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import UserTaxForm from '../../../../../billing/tax-details/components/user-tax-form';
import { Card, CardBody } from '../../../../../components/card';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';

export default function BillingTaxDetailsScreen() {
	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Tax details' ) }
					description={ __( 'Configure tax details (VAT/GST/CT) to be included on all receipts.' ) }
				/>
			}
		>
			<Stack direction="column" gap="sm" className="user-tax-info__form">
				<Card>
					<CardBody>
						<UserTaxForm />
					</CardBody>
				</Card>
			</Stack>
		</PageLayout>
	);
}
