import { siteGranularBackupDownloadInitiateMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	Button,
	VisuallyHidden,
} from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf, _n } from '@wordpress/i18n';
import { useCallback, useId, useState } from 'react';
import FileBrowser from '../../../../../my-sites/backup/backup-contents-page/file-browser';
import { useFileBrowserContext } from '../../../../../my-sites/backup/backup-contents-page/file-browser/file-browser-context';
import { useAnalytics } from '../../../../app/analytics';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody, CardHeader } from '../../../../components/card';
import { useFormattedTime } from '../../../../components/formatted-time';
import Grid from '../../../../components/grid';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import KnownThreatsNotice from '../known-threats-notice';
import { ImagePreview } from './image-preview';
import type { ActivityLogEntry, Site } from '@automattic/api-core';

interface BackupDetailsProps {
	backup: ActivityLogEntry;
	site: Site;
	restoreLinkTo?: string;
	timezoneString?: string;
	gmtOffset?: number;
	onRequestRestore?: () => void;
	onRequestDownload?: () => void;
	onGranularDownloadReady?: ( downloadId: number ) => void;
}

export function BackupDetails( {
	backup,
	site,
	restoreLinkTo,
	timezoneString,
	gmtOffset,
	onRequestRestore,
	onRequestDownload,
	onGranularDownloadReady,
}: BackupDetailsProps ) {
	const { recordTracksEvent } = useAnalytics();
	const publishedTimestamp = backup.published || backup.last_published;
	const formattedTime = useFormattedTime(
		publishedTimestamp,
		{
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZoneName: 'longOffset',
		},
		timezoneString,
		gmtOffset
	);
	const { fileBrowserState } = useFileBrowserContext();
	const { totalItems: selectedFilesCount } = fileBrowserState.getCheckList(
		Number( backup.rewind_id )
	);

	// Granular backup download mutation
	const { mutate: granularDownloadMutate, isPending: isGranularDownloadPending } = useMutation(
		siteGranularBackupDownloadInitiateMutation( site.ID )
	);

	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const direction = isSmallViewport ? 'column-reverse' : 'row';

	const handleGranularDownloadClick = useCallback( () => {
		const browserCheckList = fileBrowserState.getCheckList( Number( backup.rewind_id ) );
		const includePaths = browserCheckList.includeList.map( ( item ) => item.id ).join( ',' );
		const excludePaths = browserCheckList.excludeList.map( ( item ) => item.id ).join( ',' );

		recordTracksEvent( 'calypso_dashboard_backup_granular_download_request' );

		granularDownloadMutate(
			{
				rewindId: backup.rewind_id,
				includePaths,
				excludePaths,
			},
			{
				onSuccess: ( downloadId ) => {
					onGranularDownloadReady?.( downloadId );
				},
			}
		);
	}, [
		fileBrowserState,
		recordTracksEvent,
		granularDownloadMutate,
		backup.rewind_id,
		onGranularDownloadReady,
	] );

	const [ hasKnownThreats, setHasKnownThreats ] = useState( false );
	// Keyed by backup, so selecting another backup asks again.
	const [ acknowledgedRewindId, setAcknowledgedRewindId ] = useState< string | null >( null );
	const acknowledged = acknowledgedRewindId === backup.rewind_id;
	const handleAcknowledgedChange = useCallback(
		( value: boolean ) => setAcknowledgedRewindId( value ? backup.rewind_id : null ),
		[ backup.rewind_id ]
	);

	const hasSelectedFiles = selectedFilesCount > 0;
	const awaitingAcknowledgement = hasKnownThreats && ! acknowledged;
	const acknowledgementHintId = useId();
	const acknowledgementHint = __(
		'To restore this backup, confirm that you understand it contains known threats.'
	);
	let downloadLabel: string = __( 'Download backup' );
	let restoreLabel: string = __( 'Restore to this point' );
	let acknowledgedMessage: string = __(
		'You can now restore this backup with "Restore to this point", at the top of this panel.'
	);
	if ( 1 === selectedFilesCount ) {
		// eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
		downloadLabel = _n( 'Download selected file', 'Download selected files', 1 );
		// eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
		restoreLabel = _n( 'Restore selected file', 'Restore selected files', 1 );
		// eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
		acknowledgedMessage = _n(
			'You can now restore this backup with "Restore selected file", at the top of this panel.',
			'You can now restore this backup with "Restore selected files", at the top of this panel.',
			1
		);
	} else if ( hasSelectedFiles ) {
		downloadLabel = __( 'Download selected files' );
		restoreLabel = __( 'Restore selected files' );
		acknowledgedMessage = __(
			'You can now restore this backup with "Restore selected files", at the top of this panel.'
		);
	}
	const showActions = !! ( onRequestRestore || onRequestDownload );
	const actions =
		showActions && backup.rewind_id ? (
			<ButtonStack alignment="stretch" justify="center" direction={ direction }>
				<Button
					variant="tertiary"
					size={ isSmallViewport ? 'default' : 'compact' }
					onClick={ hasSelectedFiles ? handleGranularDownloadClick : onRequestDownload }
					style={ { justifyContent: 'center' } }
					disabled={ isGranularDownloadPending }
					isBusy={ isGranularDownloadPending }
				>
					{ downloadLabel }
				</Button>
				{ /* The warning's checkbox shows why it's off; screen readers get it from the description. */ }
				<Button
					variant="primary"
					size={ isSmallViewport ? 'default' : 'compact' }
					onClick={ onRequestRestore }
					style={ { justifyContent: 'center' } }
					disabled={ awaitingAcknowledgement }
					accessibleWhenDisabled
					aria-describedby={ awaitingAcknowledgement ? acknowledgementHintId : undefined }
				>
					{ restoreLabel }
				</Button>
				{ awaitingAcknowledgement && (
					<VisuallyHidden id={ acknowledgementHintId }>{ acknowledgementHint }</VisuallyHidden>
				) }
			</ButtonStack>
		) : null;

	return (
		<Card>
			<CardHeader direction="column" expanded={ false }>
				<SectionHeader title={ backup.summary } actions={ ! isSmallViewport ? actions : null } />
				{ isSmallViewport ? actions : null }
			</CardHeader>
			<CardBody style={ { minHeight: '300px' } }>
				<VStack>
					<Text size={ 14 } weight={ 500 }>
						{ backup.content.text }
					</Text>
					<HStack alignment="left" spacing={ 1 }>
						<Text variant="muted">{ formattedTime }</Text>
						{ backup.actor?.name && (
							<Text variant="muted">
								{
									/* translators: %s is the name of the person/system who performed the backup */
									sprintf( __( 'by %s' ), backup.actor.name )
								}
							</Text>
						) }
					</HStack>
					<KnownThreatsNotice
						site={ site }
						rewindId={ backup.rewind_id }
						restoreLinkTo={ restoreLinkTo }
						requireAcknowledgement={ !! onRequestRestore }
						acknowledged={ acknowledged }
						onAcknowledgedChange={ handleAcknowledgedChange }
						onKnownThreatsChange={ setHasKnownThreats }
						// The restore button comes before the checkbox, in the panel header.
						acknowledgedMessage={ acknowledgedMessage }
					/>
					<Grid templateColumns="repeat(auto-fit, minmax(200px, 1fr))" gap="md">
						{ backup.streams ? (
							backup.streams.map( ( item, index ) => (
								<ImagePreview key={ index } item={ item } multipleImages />
							) )
						) : (
							<ImagePreview item={ backup } />
						) }
					</Grid>
					{ !! backup.object?.backup_period && (
						<div className="backup-details__file-browser">
							<FileBrowser
								key={ backup.rewind_id }
								rewindId={ Number( backup.rewind_id ) }
								siteId={ site.ID }
								siteSlug={ site.slug }
								isRestoreEnabled={ !! onRequestRestore }
								restoreDisabledHint={ awaitingAcknowledgement ? acknowledgementHint : undefined }
								onTrackEvent={ recordTracksEvent }
								source="dashboard"
								onRequestGranularRestore={ onRequestRestore }
							/>
						</div>
					) }
				</VStack>
			</CardBody>
		</Card>
	);
}
