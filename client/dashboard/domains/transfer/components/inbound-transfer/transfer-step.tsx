import { Domain, Purchase } from '@automattic/api-core';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { purchaseSettingsRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/route';
import { Card, CardBody } from '../../../../components/card';
import InlineSupportLink from '../../../../components/inline-support-link';
import RouterLink from '../../../../components/router-link';
import SegmentedBar, { type SegmentedBarSegment } from '../../../../components/segmented-bar';
import { Text } from '../../../../components/text';
import { shouldShowRemoveAction } from '../../../overview/utils/domain-actions';
import type { ReactNode } from 'react';

interface InboundTransferStepProps {
	icon: ReactNode;
	title: string;
	badge?: ReactNode;
	subtitle?: ReactNode;
	progress: { currentStep: number; color: string };
	children: ReactNode;
	domain: Domain;
	purchase?: Purchase;
}

const segment = ( step: number, currentStep: number, color: string ): SegmentedBarSegment => {
	return {
		id: step.toString(),
		value: 33,
		color: currentStep >= step ? color : 'var(--dashboard-header__divider-color)',
	};
};

export const InboundTransferStep = ( {
	icon,
	title,
	badge,
	subtitle,
	progress,
	children,
	domain,
	purchase,
}: InboundTransferStepProps ) => {
	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="xl">
					<Stack direction="column" gap="md">
						<Stack gap="sm" align="center" justify="flex-start">
							{ icon }
							<Text size={ 15 }>{ title }</Text>
							{ badge }
						</Stack>
						{ subtitle && <Text variant="muted">{ subtitle }</Text> }
					</Stack>
					<SegmentedBar
						style={ {
							// @ts-expect-error -- Custom CSS variable.
							'--segmented-bar-bg': 'transparent',
						} }
						gap={ 8 }
						radius={ 4 }
						height={ 4 }
						roundedSegments
						segments={ [
							segment( 1, progress.currentStep, progress.color ),
							segment( 2, progress.currentStep, progress.color ),
							segment( 3, progress.currentStep, progress.color ),
						] }
						showLabels={ false }
					/>
					<div>{ children }</div>
					<Stack direction="column" gap="lg">
						<Text size="medium" weight={ 500 }>
							{ __( 'Need help?' ) }
						</Text>
						<Stack direction="column" gap="sm">
							<InlineSupportLink supportContext="transfer-domain-name-to-wordpress-com">
								{ __( 'Domain name transfer guide' ) }
							</InlineSupportLink>
							<InlineSupportLink supportContext="general-support-options">
								{ __( 'Contact support' ) }
							</InlineSupportLink>
							{ purchase && shouldShowRemoveAction( domain, purchase ) && (
								<RouterLink
									to={ purchaseSettingsRoute.fullPath }
									params={ { purchaseId: purchase.ID } }
								>
									{ __( 'Cancel transfer' ) }
								</RouterLink>
							) }
						</Stack>
					</Stack>
				</Stack>
			</CardBody>
		</Card>
	);
};
