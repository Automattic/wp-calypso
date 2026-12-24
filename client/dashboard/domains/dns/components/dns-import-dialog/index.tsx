import { domainDnsMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Modal, Button, CheckboxControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState, useEffect } from 'react';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import Divider from '../../../../components/divider';
import { Text } from '../../../../components/text';
import type { DnsRecord } from '@automattic/api-core';

interface DnsImportDialogProps {
	isOpen: boolean;
	domainName: string;
	records: DnsRecord[];
	onConfirm: () => void;
	onCancel: () => void;
}

export default function DnsImportDialog( {
	isOpen,
	domainName,
	records,
	onConfirm,
	onCancel,
}: DnsImportDialogProps ) {
	const [ selectedRecords, setSelectedRecords ] = useState< Set< string > >( new Set() );

	const updateDnsMutation = useMutation(
		withSnackbar( domainDnsMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'DNS records saved for %s.' ), domainName ),
			error: { source: 'server' },
		} )
	);

	// Initialize all records as selected when records change
	useEffect( () => {
		if ( records.length > 0 ) {
			const allRecordIds = new Set(
				records.map( ( record, index ) => `${ record.type }-${ record.name }-${ index }` )
			);
			setSelectedRecords( allRecordIds );
		}
	}, [ records ] );

	if ( ! isOpen ) {
		return null;
	}

	const numberOfSelectedRecords = selectedRecords.size;

	const toggleRecord = ( recordId: string ) => {
		const newSelectedRecords = new Set( selectedRecords );
		if ( newSelectedRecords.has( recordId ) ) {
			newSelectedRecords.delete( recordId );
		} else {
			newSelectedRecords.add( recordId );
		}
		setSelectedRecords( newSelectedRecords );
	};

	const toggleAllRecords = () => {
		if ( numberOfSelectedRecords === records.length ) {
			// If all are selected, unselect all
			setSelectedRecords( new Set() );
		} else {
			// If not all are selected, select all
			const allRecordIds = new Set(
				records.map( ( record, index ) => `${ record.type }-${ record.name }-${ index }` )
			);
			setSelectedRecords( allRecordIds );
		}
	};

	const handleConfirm = () => {
		// Filter only selected records
		const selectedRecordsData = records.filter( ( record, index ) =>
			selectedRecords.has( `${ record.type }-${ record.name }-${ index }` )
		);

		// Use domainDnsMutation to add the selected records
		updateDnsMutation.mutate(
			{
				recordsToAdd: selectedRecordsData,
			},
			{
				onSuccess: () => {
					onConfirm();
				},
				onError: () => {
					onCancel();
				},
			}
		);
	};

	const renderRecordAsString = ( record: DnsRecord ) => {
		const recordAsString = `${ record.name } ${ record.type }`;

		switch ( record.type ) {
			case 'A':
			case 'AAAA':
			case 'CNAME':
			case 'NS':
			case 'TXT':
				return `${ recordAsString } ${ record.data }`;
			case 'MX':
				return `${ recordAsString } ${ record.aux } ${ record.data }`;
			case 'SRV':
				return `${ record.service }.${ record.protocol }.${ recordAsString } ${ record.aux } ${ record.weight } ${ record.port } ${ record.data }`;
			default:
				return recordAsString;
		}
	};

	const renderHeader = () => {
		const headerLabel = `${ numberOfSelectedRecords !== 1 ? 's' : '' } selected`;

		return (
			<CheckboxControl
				__nextHasNoMarginBottom
				checked={ numberOfSelectedRecords === records.length }
				indeterminate={ numberOfSelectedRecords > 0 && numberOfSelectedRecords < records.length }
				onChange={ toggleAllRecords }
				label={ `${ numberOfSelectedRecords } record${ headerLabel }` }
			/>
		);
	};

	const renderRecordRow = ( record: DnsRecord, index: number ) => {
		const recordId = `${ record.type }-${ record.name }-${ index }`;
		const isSelected = selectedRecords.has( recordId );

		return (
			<div key={ index } style={ { marginBottom: '8px', wordBreak: 'break-all' } }>
				<CheckboxControl
					__nextHasNoMarginBottom
					checked={ isSelected }
					onChange={ () => toggleRecord( recordId ) }
					label={ renderRecordAsString( record ) }
				/>
			</div>
		);
	};

	return (
		<Modal title={ __( 'Import DNS records' ) } onRequestClose={ onCancel }>
			<Stack direction="column" gap="xl">
				{ records.length > 0 ? (
					<>
						<Text>
							{ __(
								'Select the DNS records you want to import. Please review them before confirming.'
							) }
						</Text>
						<Stack direction="column" gap="sm">
							{ renderHeader() }
							<Divider />
							{ records.map( ( record, index ) => renderRecordRow( record, index ) ) }
						</Stack>
					</>
				) : (
					<Text>{ __( 'We couldn’t find valid DNS records in the selected BIND file.' ) }</Text>
				) }

				<ButtonStack justify="flex-end">
					{ records.length > 0 ? (
						<>
							<Button
								__next40pxDefaultSize
								variant="tertiary"
								onClick={ onCancel }
								disabled={ updateDnsMutation.isPending }
							>
								{ __( 'Cancel' ) }
							</Button>
							<Button
								__next40pxDefaultSize
								variant="primary"
								isBusy={ updateDnsMutation.isPending }
								onClick={ handleConfirm }
								disabled={ numberOfSelectedRecords === 0 || updateDnsMutation.isPending }
							>
								{ __( 'Import selected records' ) }
							</Button>
						</>
					) : (
						<Button __next40pxDefaultSize variant="primary" onClick={ onCancel }>
							{ __( 'Ok' ) }
						</Button>
					) }
				</ButtonStack>
			</Stack>
		</Modal>
	);
}
