import { siteSettingsQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { useState } from 'react';
import { useFileBrowserContext } from '../../../../../my-sites/backup/backup-contents-page/file-browser/file-browser-context';
import { useAnalytics } from '../../../../app/analytics';
import { Card, CardBody } from '../../../../components/card';
import { useFormattedTime } from '../../../../components/formatted-time';
import { appendSiteUtcOffset } from '../../../../utils/datetime';
import SiteBackupRestoreError from './error';
import SiteBackupRestoreForm from './form';
import SiteBackupGranularRestoreForm from './granular-form';
import SiteBackupRestoreProgress from './progress';
import SiteBackupRestoreSuccess from './success';
import type { RestoreTrackingProps } from './types';
import type { Site } from '@automattic/api-core';

type RestoreStep = 'form' | 'progress' | 'success' | 'error';

export function BackupRestoreFlow( {
	site,
	rewindId,
	restoreLinkTo,
}: {
	site: Site;
	rewindId: string;
	restoreLinkTo?: string;
} ) {
	const { data: siteSettings } = useSuspenseQuery( siteSettingsQuery( site.ID ) );
	const gmtOffset = siteSettings.gmt_offset;
	const timezoneString = siteSettings.timezone_string;

	const [ currentStep, setCurrentStep ] = useState< RestoreStep >( 'form' );
	const [ restoreId, setRestoreId ] = useState< number | null >( null );
	const { createSuccessNotice } = useDispatch( noticesStore );
	const { recordTracksEvent } = useAnalytics();
	const { fileBrowserState } = useFileBrowserContext();
	const browserSelectedList = fileBrowserState.getSelectedList( Number( rewindId ) );
	const hasSelectedFiles = browserSelectedList.length > 0;
	const hasSelectedAllFiles = browserSelectedList[ 0 ]?.path === '//';

	const handleRestoreInitiate = ( newRestoreId: number, trackingProps?: RestoreTrackingProps ) => {
		recordTracksEvent( 'calypso_dashboard_backups_restore_started', trackingProps );
		setCurrentStep( 'progress' );
		setRestoreId( newRestoreId );
	};

	const handleRestoreComplete = () => {
		recordTracksEvent( 'calypso_dashboard_backups_restore_completed' );
		setCurrentStep( 'success' );
		createSuccessNotice( __( 'Site restore completed.' ), {
			type: 'snackbar',
		} );
	};

	const handleRestoreError = () => {
		recordTracksEvent( 'calypso_dashboard_backups_restore_failed' );
		setCurrentStep( 'error' );
	};

	const handleRetry = () => {
		recordTracksEvent( 'calypso_dashboard_backups_restore_retry' );
		setCurrentStep( 'form' );
		setRestoreId( null );
	};

	const pointInTime = new Date( parseFloat( rewindId ) * 1000 );
	const formattedPointInTime = useFormattedTime(
		pointInTime.toISOString(),
		{
			dateStyle: 'medium',
			timeStyle: 'short',
		},
		timezoneString,
		gmtOffset
	);
	const restorePointDate = appendSiteUtcOffset(
		formattedPointInTime,
		pointInTime,
		timezoneString,
		gmtOffset
	);

	const renderStep = () => {
		switch ( currentStep ) {
			case 'form':
				return hasSelectedFiles && ! hasSelectedAllFiles ? (
					<SiteBackupGranularRestoreForm
						site={ site }
						restoreLinkTo={ restoreLinkTo }
						siteId={ site.ID }
						rewindId={ rewindId }
						restorePointDate={ restorePointDate }
						onRestoreInitiate={ handleRestoreInitiate }
					/>
				) : (
					<SiteBackupRestoreForm
						site={ site }
						restoreLinkTo={ restoreLinkTo }
						siteId={ site.ID }
						rewindId={ rewindId }
						restorePointDate={ restorePointDate }
						onRestoreInitiate={ handleRestoreInitiate }
					/>
				);
			case 'progress':
				return restoreId ? (
					<SiteBackupRestoreProgress
						site={ site }
						restoreId={ restoreId }
						onRestoreComplete={ handleRestoreComplete }
						onRestoreError={ handleRestoreError }
					/>
				) : null;
			case 'success':
				return <SiteBackupRestoreSuccess site={ site } restorePointDate={ restorePointDate } />;
			case 'error':
				return <SiteBackupRestoreError onRetry={ handleRetry } />;
		}
	};

	if ( currentStep === 'success' ) {
		return <>{ renderStep() }</>;
	}

	return (
		<Card>
			<CardBody>
				<VStack spacing={ 4 }>{ renderStep() }</VStack>
			</CardBody>
		</Card>
	);
}
