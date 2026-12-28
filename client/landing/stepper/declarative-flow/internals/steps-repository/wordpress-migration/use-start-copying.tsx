import {
	siteWordPressMigrationConfigureMutation,
	siteWordPressMigrationRunMutation,
	siteWordPressMigrationStatusQuery,
} from '@automattic/api-queries';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useI18n } from '@wordpress/react-i18n';
import { Notice } from '@wordpress/ui';

export const MANUAL_INSTALL = 'manual-wpcom-install';
export const JETPACK_INSTALL = 'jetpack-plugin-install';

export type StartCopying = ReturnType< typeof useStartCopying >;

/**
 * Starts copying a source connected with the plugin. Once the run starts, the step moves on to copying.
 */
export function useStartCopying( {
	siteId,
	isRetry,
}: {
	siteId: number;
	// After a failed run, which only needs running again.
	isRetry: boolean;
} ) {
	const queryClient = useQueryClient();
	// The shared mutations refresh the dashboard's query client, not Stepper's, so a refused or partial start is read
	// again here: it may already be running, or have been reset by configuring.
	const refresh = () =>
		queryClient.invalidateQueries( {
			queryKey: siteWordPressMigrationStatusQuery( siteId ).queryKey,
		} );
	const configure = useMutation( {
		...siteWordPressMigrationConfigureMutation( siteId ),
		onError: refresh,
	} );
	const run = useMutation( {
		...siteWordPressMigrationRunMutation( siteId ),
		// The run answers with the status it started. The shared mutation sets it on the dashboard's query client, not
		// Stepper's, so it's set here too.
		onSuccess: async ( started ) => {
			const { queryKey } = siteWordPressMigrationStatusQuery( siteId );
			// A status request still in flight would overwrite this with the migration before it started.
			await queryClient.cancelQueries( { queryKey } );
			queryClient.setQueryData( queryKey, started );
		},
		onError: refresh,
	} );

	return {
		begin: () => {
			// A failed run from the last try stays on screen until this one runs, so clear it now.
			run.reset();
			// Configuring again would forget what was accepted last time, like an unverified certificate.
			if ( isRetry ) {
				return run.mutate( {} );
			}
			configure.mutate(
				{ source_connection: { method: MANUAL_INSTALL } },
				{ onSuccess: () => run.mutate( {} ) }
			);
		},
		// The run installs the plugin on the source itself, through its Jetpack connection.
		installViaJetpack: () => {
			run.reset();
			configure.mutate(
				{ source_connection: { method: JETPACK_INSTALL } },
				{ onSuccess: () => run.mutate( {} ) }
			);
		},
		// Runs again, past the findings it stopped on.
		accept: ( codes: string[] ) => {
			run.reset();
			run.mutate( { accept_findings: codes } );
		},
		isStarting: configure.isPending || run.isPending,
		hasFailed: configure.isError || run.isError,
	};
}

export function StartError() {
	const { __ } = useI18n();
	return (
		<Notice.Root intent="error" role="alert">
			<Notice.Description>
				{ __( 'We couldn’t start copying your site. Please try again.' ) }
			</Notice.Description>
		</Notice.Root>
	);
}
