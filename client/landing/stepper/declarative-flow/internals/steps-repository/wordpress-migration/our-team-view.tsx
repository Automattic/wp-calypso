import {
	siteWordPressMigrationCancelHandoffMutation,
	siteWordPressMigrationStatusQuery,
} from '@automattic/api-queries';
import { Step } from '@automattic/onboarding';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { Notice } from '@wordpress/ui';
import { MigrationLayout } from './layout';
import { getStages } from './migration-progress';
import type { WordPressMigrationStatus } from '@automattic/api-core';

// What stopped the run, when something did.
export const getStoppedBy = ( status?: WordPressMigrationStatus ) =>
	status?.findings.find( ( { severity } ) => severity === 'failure' );

/**
 * A failed run the server handed to our team: they can let our team take it from here, or take it back and see the
 * run as it failed.
 */
export function OurTeamView( {
	siteId,
	migration,
	sourceUrl,
	sourceAddress,
	onShareAccess,
}: {
	siteId: number;
	migration: WordPressMigrationStatus;
	sourceUrl: string;
	sourceAddress: string;
	onShareAccess: () => void;
} ) {
	const { __ } = useI18n();
	const queryClient = useQueryClient();
	// Once it's read again, the step shows the run as it failed.
	const takeBack = useMutation( {
		...siteWordPressMigrationCancelHandoffMutation( siteId ),
		onSettled: () =>
			queryClient.invalidateQueries( {
				queryKey: siteWordPressMigrationStatusQuery( siteId ).queryKey,
			} ),
	} );
	const stoppedBy = getStoppedBy( migration );
	const stage = getStages( __ ).find( ( { phases } ) => phases.includes( migration.phase ) );

	return (
		<MigrationLayout
			sourceUrl={ sourceUrl }
			sourceAddress={ sourceAddress }
			title={ __( 'Something went wrong' ) }
		>
			<Step.Heading
				align="left"
				text={ __( 'Something went wrong' ) }
				subText={ __(
					'Your migration ran into an error. Give our team access to your site and we’ll move it for you.'
				) }
			/>
			{ stoppedBy && (
				<div className="wordpress-migration-step__note">
					<strong>
						{ sprintf(
							/* translators: %s: what stopped the migration, e.g. "We couldn’t connect to the migration plugin". */
							__( 'What stopped the migration: %s' ),
							stoppedBy.label
						) }
					</strong>
					<p>{ stoppedBy.message }</p>
					{ stage && (
						<p>
							{
								/* translators: %s: the stage the migration was on, e.g. Copying. */
								sprintf( __( 'Stage: %s' ), stage.label )
							}
						</p>
					) }
				</div>
			) }
			{ takeBack.isError && (
				<Notice.Root intent="error" role="alert">
					<Notice.Description>
						{ __( 'We couldn’t take your migration back from our team. Please try again.' ) }
					</Notice.Description>
				</Notice.Root>
			) }
			<div className="wordpress-migration-step__actions">
				<Step.PrimaryButton disabled={ takeBack.isPending } onClick={ onShareAccess }>
					{ __( 'Have our team do this' ) }
				</Step.PrimaryButton>
				<Step.LinkButton disabled={ takeBack.isPending } onClick={ () => takeBack.mutate() }>
					{ __( 'Continue on my own' ) }
				</Step.LinkButton>
			</div>
		</MigrationLayout>
	);
}
