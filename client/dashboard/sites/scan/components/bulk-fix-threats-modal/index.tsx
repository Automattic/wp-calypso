import { __experimentalVStack as VStack, Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, _n } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { useEffect } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';
import { useFixThreats } from '../../hooks/use-fix-threats';
import { ThreatsDetailCard } from '../threats-detail-card';
import type { Threat, Site } from '@automattic/api-core';
import type { RenderModalProps } from '@wordpress/dataviews';

interface BulkFixThreatsModalProps extends RenderModalProps< Threat > {
	site: Site;
}

export function BulkFixThreatsModal( { items, closeModal, site }: BulkFixThreatsModalProps ) {
	const bulkFixableThreats = items.filter(
		( item ) => item.fixable?.extras?.is_bulk_fixable !== false
	);
	const bulkFixableIds = new Set( bulkFixableThreats.map( ( item ) => item.id ) );
	const remainingThreats = items.filter( ( item ) => ! bulkFixableIds.has( item.id ) );

	const { recordTracksEvent } = useAnalytics();
	const { createSuccessNotice, createErrorNotice } = useDispatch( noticesStore );

	const { startFix, isFixing, status, error } = useFixThreats(
		site.ID,
		Array.from( bulkFixableIds )
	);

	useEffect( () => {
		recordTracksEvent( 'calypso_dashboard_scan_bulk_fix_threats_modal_open', {
			threat_count: bulkFixableThreats.length,
		} );
	}, [ recordTracksEvent, bulkFixableThreats.length ] );

	useEffect( () => {
		if ( status.isComplete && ! isFixing ) {
			closeModal?.();

			if ( status.allFixed ) {
				recordTracksEvent( 'calypso_dashboard_scan_bulk_fix_threats_success' );
				createSuccessNotice(
					1 === bulkFixableThreats.length
						? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
							_n( 'Threat fixed.', 'All threats were successfully fixed.', 1 )
						: __( 'All threats were successfully fixed.' ),
					{
						type: 'snackbar',
					}
				);
			} else {
				recordTracksEvent( 'calypso_dashboard_scan_bulk_fix_threats_failed' );
				createErrorNotice(
					1 === bulkFixableThreats.length
						? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
							_n(
								'Failed to fix threat. Please contact support.',
								'Not all threats could be fixed. Please contact support.',
								1
							)
						: __( 'Not all threats could be fixed. Please contact support.' ),
					{
						type: 'snackbar',
					}
				);
			}
		}
	}, [
		status,
		isFixing,
		closeModal,
		createSuccessNotice,
		createErrorNotice,
		bulkFixableThreats.length,
		recordTracksEvent,
	] );

	useEffect( () => {
		if ( error ) {
			closeModal?.();
			createErrorNotice(
				1 === bulkFixableThreats.length
					? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
						_n(
							'Error fixing threat. Please contact support.',
							'Error fixing threats. Please contact support.',
							1
						)
					: __( 'Error fixing threats. Please contact support.' ),
				{
					type: 'snackbar',
				}
			);
		}
	}, [ error, closeModal, createErrorNotice, bulkFixableThreats.length ] );

	const handleFixThreats = () => {
		recordTracksEvent( 'calypso_dashboard_scan_bulk_fix_threats_click', {
			threat_count: bulkFixableThreats.length,
		} );
		startFix();
	};

	const bulkFixableSection = (
		<>
			<Text variant="muted">
				{ 1 === bulkFixableThreats.length
					? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
						_n(
							'Jetpack will be fixing the selected threat and low risk item:',
							'Jetpack will be fixing the selected threats and low risk items:',
							1
						)
					: __( 'Jetpack will be fixing the selected threats and low risk items:' ) }
			</Text>
			<ThreatsDetailCard threats={ bulkFixableThreats } />
		</>
	);

	const remainingThreatsSection = (
		<>
			<Text variant="muted">
				{ 1 === remainingThreats.length
					? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
						_n(
							'This threat cannot be fixed in bulk because individual confirmation is required:',
							'These threats cannot be fixed in bulk because individual confirmation is required:',
							1
						)
					: __(
							'These threats cannot be fixed in bulk because individual confirmation is required:'
						) }
			</Text>
			<ThreatsDetailCard threats={ remainingThreats } />
		</>
	);

	const canBulkFix = bulkFixableThreats.length > 0;
	const isSingleThreat = 1 === bulkFixableThreats.length;
	let fixButtonLabel: string = isSingleThreat
		? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
			_n( 'Fix threat', 'Fix all threats', 1 )
		: __( 'Fix all threats' );
	if ( isFixing ) {
		fixButtonLabel = isSingleThreat
			? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
				_n( 'Fixing threat…', 'Fixing threats…', 1 )
			: __( 'Fixing threats…' );
	}

	return (
		<VStack spacing={ 4 }>
			{ canBulkFix && bulkFixableSection }
			{ remainingThreats.length > 0 && remainingThreatsSection }
			<ButtonStack justify="flex-end">
				<Button __next40pxDefaultSize variant="tertiary" onClick={ closeModal }>
					{ __( 'Cancel' ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ handleFixThreats }
					isBusy={ isFixing }
					disabled={ ! canBulkFix || isFixing }
				>
					{ fixButtonLabel }
				</Button>
			</ButtonStack>
		</VStack>
	);
}
