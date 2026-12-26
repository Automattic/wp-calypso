import { useHasEnTranslation } from '@automattic/i18n-utils';
import { Icon } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { close, info } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { intlFormat } from 'date-fns';
import { Text } from '../../../../components/text';
import { DisplayVariant, isExpiredAndInGracePeriod } from '../../../../utils/purchase';
import {
	getCancelLossIntro,
	getFallbackLossItems,
	getRemoveLossIntro,
	getSingleItemCancelCopy,
	getSingleItemRemoveCopy,
} from '../../utils/get-confirmation-copy';
import type { Purchase, CancellationFeature } from '@automattic/api-core';

type FeatureObject = {
	getSlug: () => string;
	getTitle: ( params?: { domainName?: string } ) => string;
};

const CancelPurchaseFeatureList = ( {
	purchase,
	displayVariant,
	cancellationFeatures,
	cancellationChanges,
	atomicTransferDate,
}: {
	purchase: Purchase;
	displayVariant: DisplayVariant;
	cancellationFeatures: CancellationFeature[];
	cancellationChanges: FeatureObject[];
	atomicTransferDate?: string;
} ) => {
	const hasEnTranslation = useHasEnTranslation();

	// Use the server-provided cancellation feature list, falling back to a
	// per-product-type item so every confirmation screen shows at least one
	// concrete thing the user is giving up.
	let lossItems: Array< { key: string; title: string; lossDescription?: string } >;
	if ( cancellationFeatures.length ) {
		lossItems = cancellationFeatures
			.filter( ( feature ): feature is CancellationFeature => Boolean( feature ) )
			.map( ( feature ) => ( {
				key: String( feature.feature_id ),
				title: feature.title,
				lossDescription: feature.loss_description,
			} ) );
	} else {
		lossItems = getFallbackLossItems( purchase ).map( ( title, idx ) => ( {
			key: `fallback-${ idx }`,
			title,
		} ) );
	}

	if ( ! lossItems.length && ! cancellationChanges.length ) {
		return null;
	}

	// Full date ("April 16, 2027") — not abbreviated — in the intro so the user
	// sees the exact expiry before the losses list. Only for Cancel variant;
	// Remove happens immediately, no future date to surface.
	// Use non-breaking spaces in the formatted date so it never wraps mid-date
	// (e.g. "April\n16, 2027").
	const fullExpiryDate = purchase.expiry_date
		? intlFormat( purchase.expiry_date, { dateStyle: 'long' }, { locale: 'en-US' } ).replace(
				/ /g,
				'\u00a0'
			)
		: '';
	const inGracePeriod = isExpiredAndInGracePeriod( purchase );
	const introCopy =
		displayVariant === 'remove'
			? getRemoveLossIntro( purchase )
			: getCancelLossIntro( purchase, fullExpiryDate, inGracePeriod );

	let changesIntro: string = purchase.is_plan
		? __( 'We will also make these changes to your site:' )
		: __( "Here's what will happen:" );
	if (
		atomicTransferDate &&
		hasEnTranslation( 'On %(atomicTransferDate)s, we will also make these changes to your site:' )
	) {
		changesIntro = sprintf(
			/* translators: %(atomicTransferDate)s is a date */
			__( 'On %(atomicTransferDate)s, we will also make these changes to your site:' ),
			{ atomicTransferDate }
		);
	}

	return (
		<Stack direction="column" gap="xl">
			{ lossItems.length === 1 ? (
				<Text render={ <p /> }>
					{ displayVariant === 'remove'
						? getSingleItemRemoveCopy( purchase )
						: getSingleItemCancelCopy( purchase, fullExpiryDate, inGracePeriod ) }
				</Text>
			) : (
				lossItems.length > 0 && (
					<Stack direction="column" gap="sm">
						<Text render={ <p /> }>{ introCopy }</Text>
						<Stack
							direction="column"
							gap="xs"
							render={ <ul /> }
							style={ { listStyle: 'none', padding: 0, margin: 0 } }
						>
							{ lossItems.map( ( item ) => (
								<li key={ item.key }>
									<Stack gap="sm" align="flex-start" justify="flex-start">
										<Icon
											size={ 20 }
											icon={ close }
											style={ {
												flexShrink: 0,
												color: 'var( --dashboard__foreground-color-error )',
											} }
										/>
										<Stack direction="column" gap="xs">
											<span>{ item.title }</span>
											{ item.lossDescription && <Text tone="muted">{ item.lossDescription }</Text> }
										</Stack>
									</Stack>
								</li>
							) ) }
						</Stack>
					</Stack>
				)
			) }
			{ cancellationChanges.length > 0 && (
				<Stack direction="column" gap="sm">
					<Text render={ <p /> }>{ changesIntro }</Text>
					<Stack
						direction="column"
						gap="xs"
						render={ <ul /> }
						style={ { listStyle: 'none', padding: 0, margin: 0 } }
					>
						{ cancellationChanges.map( ( change ) => (
							<li key={ change.getSlug() }>
								<Stack gap="sm" align="flex-start" justify="flex-start">
									<Icon
										size={ 20 }
										icon={ info }
										style={ {
											flexShrink: 0,
											color: 'var( --dashboard__foreground-color-warning )',
										} }
									/>
									<span>{ change.getTitle() }</span>
								</Stack>
							</li>
						) ) }
					</Stack>
				</Stack>
			) }
		</Stack>
	);
};

export default CancelPurchaseFeatureList;
