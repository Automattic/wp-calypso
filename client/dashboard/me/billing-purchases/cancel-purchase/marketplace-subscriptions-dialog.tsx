import { Modal, __experimentalVStack as VStack, Button } from '@wordpress/components';
import { sprintf, __, _x, _n } from '@wordpress/i18n';
import * as React from 'react';
import { ButtonStack } from '../../../components/button-stack';
import type { Purchase } from '@automattic/api-core';

interface MarketPlaceSubscriptionsWarningProps {
	planName: string;
	closeDialog: () => void;
	removePlan: () => void;
	isDialogVisible: boolean;
	isRemoving?: boolean;
	activeSubscriptions: Purchase[];
	sectionHeadingText?: string;
	primaryButtonText?: string;
	bodyParagraphText?: string;
}

const MarketPlaceSubscriptionsWarning = ( {
	planName,
	closeDialog,
	removePlan,
	isDialogVisible,
	activeSubscriptions,
	sectionHeadingText,
	primaryButtonText,
	bodyParagraphText,
}: MarketPlaceSubscriptionsWarningProps ) => {
	return (
		isDialogVisible && (
			<Modal
				title={ String(
					sectionHeadingText ??
						sprintf(
							/* translators: %(plan)s is the name of the plan */
							__( 'Remove %(plan)s' ),
							{ plan: planName }
						)
				) }
				onRequestClose={ closeDialog }
			>
				<VStack>
					<p>
						{ 1 === activeSubscriptions.length
							? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
								_n(
									'The following subscription depends on your plan:',
									'The following subscriptions depend on your plan:',
									1
								)
							: __( 'The following subscriptions depend on your plan:' ) }
					</p>
					<ul>
						{ activeSubscriptions.map( ( subscription ) => {
							return <li key={ subscription.ID }>{ subscription.product_name }</li>;
						} ) }
					</ul>
					<p>
						{ bodyParagraphText ??
							( 1 === activeSubscriptions.length
								? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
									_n(
										'You should remove this subscription before downgrading your plan. Would you like to remove this subscription and downgrade your plan?',
										'You should remove these subscriptions before downgrading your plan. Would you like to remove all subscriptions and downgrade your plan?',
										1
									)
								: __(
										'You should remove these subscriptions before downgrading your plan. Would you like to remove all subscriptions and downgrade your plan?'
									) ) }
					</p>
					<ButtonStack justify="flex-start">
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ closeDialog }
							disabled={ false /*updateDnsMutation.isPending*/ }
						>
							{ _x( 'Cancel', 'Deny this change and return to the previous screen' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="primary"
							isDestructive
							isBusy={ /*updateDnsMutation.isPending*/ false }
							onClick={ removePlan }
							disabled={ false /*numberOfSelectedRecords === 0 || updateDnsMutation.isPending*/ }
						>
							{ primaryButtonText ?? __( 'Remove Plan & All Subscriptions' ) }
						</Button>
					</ButtonStack>
				</VStack>
			</Modal>
		)
	);
};

export default MarketPlaceSubscriptionsWarning;
