import { siteBySlugQuery, siteWordPressMigrationStatusQuery } from '@automattic/api-queries';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { AssistedWordPressMigration } from '../../../../../sites/migration/components/assisted-wordpress-migration';
import { InProgressContentInfo } from '../../../../../sites/migration/components/in-progress-content-info';
import { PendingContentInfo } from '../../../../../sites/migration/components/pending-content-info';
import { StartedDIFMContentInfo } from '../../../../../sites/migration/components/started-difm-content-info';
import { WordPressMigration } from '../../../../../sites/migration/components/wordpress-migration';
import { PreparingMigration } from '../../../../../sites/migration/components/wordpress-migration/preparing';
import { getSiteDisplayName } from '../../../../../utils/site-name';
import {
	getSiteMigrationState,
	isAssistedWordPressMigration,
	isSiteMigrationInProgress,
	isWordPressMigration,
} from '../../../../../utils/site-status';
import type { Site, WordPressMigrationStatus } from '@automattic/api-core';

const PREPARING_POLL_INTERVAL = 2000;
const PREPARING_TIMEOUT = 60000;

function isSetUpAsMigration( site: Site ) {
	return isWordPressMigration( site ) || isAssistedWordPressMigration( site );
}

export default function SiteMigrationOverviewScreen( {
	siteSlug,
	isPreparing = false,
}: {
	siteSlug: string;
	isPreparing?: boolean;
} ) {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { data: site } = useSuspenseQuery( {
		...siteBySlugQuery( siteSlug ),
		// A site just set up as a migration may take a moment to read as one, so keep asking until it does.
		refetchInterval: ( { state } ) =>
			isPreparing && ! ( state.data && isSetUpAsMigration( state.data ) )
				? PREPARING_POLL_INTERVAL
				: false,
	} );
	const migrationInProgress = isSiteMigrationInProgress( site );
	// Handed to our team in the meantime, a migration is set up all the same, and a site that never becomes one
	// shouldn't keep this page waiting for good.
	const [ hasGivenUp, setHasGivenUp ] = useState( false );
	useEffect( () => {
		const timeout = setTimeout( () => setHasGivenUp( true ), PREPARING_TIMEOUT );
		return () => clearTimeout( timeout );
	}, [] );
	const isWaitingForMigration = isPreparing && ! isSetUpAsMigration( site ) && ! hasGivenUp;

	// The `beforeLoad` redirect only runs on navigation, so this handles the
	// migration completing while the page is open (e.g. refetch on window focus).
	useEffect( () => {
		if ( ! migrationInProgress && ! isWaitingForMigration ) {
			const migration = queryClient.getQueryData< WordPressMigrationStatus >(
				siteWordPressMigrationStatusQuery( site.ID ).queryKey
			);
			navigate( {
				to: '/sites/$siteSlug',
				params: { siteSlug },
				search: migration?.status === 'cancelled' ? { flash: 'migration-cancelled' } : {},
				replace: true,
				viewTransition: false,
			} );
		}
	}, [ migrationInProgress, isWaitingForMigration, navigate, siteSlug, site.ID, queryClient ] );

	// The WordPress steps lay out their own pages, without the dashboard's header.
	if ( isWaitingForMigration ) {
		return <PreparingMigration />;
	}

	if ( isWordPressMigration( site ) ) {
		return <WordPressMigration site={ site } />;
	}

	return (
		<PageLayout size="small" header={ <PageHeader title={ getSiteDisplayName( site ) } /> }>
			<MigrationView site={ site } />
		</PageLayout>
	);
}

// The WordPress views go by the migration type the site reports, the older ones by their flow sticker.
function MigrationView( { site }: { site: Site } ) {
	if ( isAssistedWordPressMigration( site ) ) {
		return <AssistedWordPressMigration site={ site } />;
	}

	const migrationState = getSiteMigrationState( site );
	if ( migrationState?.status === 'pending' ) {
		return <PendingContentInfo site={ site } />;
	}

	if ( migrationState?.type === 'difm' ) {
		return <StartedDIFMContentInfo site={ site } />;
	}

	return <InProgressContentInfo site={ site } />;
}
