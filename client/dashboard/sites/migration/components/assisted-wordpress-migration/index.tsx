import {
	siteWordPressMigrationCancelHandoffMutation,
	siteWordPressMigrationStatusQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import RouterLinkButton from '../../../../components/router-link-button';
import { Text } from '../../../../components/text';
import { WhatToExpect } from '../what-to-expect';
import { MigrationCard, StatusIcon } from '../wordpress-migration/migration-card';
import { MIGRATION_STEPS } from '../wordpress-migration/running';
import { getSourceAddress } from '../wordpress-migration/source-address';
import { MigrationSplitLayout } from '../wordpress-migration/split-layout';
import type {
	Site,
	WordPressMigrationFinding,
	WordPressMigrationStatus,
} from '@automattic/api-core';

/**
 * A WordPress migration handed to our team. The customer can take it back until our team runs it,
 * then only ask our team to stop.
 */
export function AssistedWordPressMigration( { site }: { site: Site } ) {
	const status = site.site_migration.status_v2;
	const isInProgress = status === 'in_progress';
	const cancel = useMutation(
		withSnackbar( siteWordPressMigrationCancelHandoffMutation( site.ID ), {
			success: isInProgress
				? __( 'We’ve asked our team to stop your migration.' )
				: __( 'Your migration is back with you.' ),
			error: __( 'We couldn’t cancel the request. Please try again.' ),
		} )
	);

	const cancelButton = (
		<Button
			// Beside the way forward while pending, after that the card's only action, so it sits in its footer.
			variant="link"
			__next40pxDefaultSize
			className={ status === 'pending' ? undefined : 'wordpress-migration__note-link' }
			isBusy={ cancel.isPending }
			disabled={ cancel.isPending || cancel.isSuccess }
			onClick={ () => cancel.mutate() }
		>
			{ getCancelLabel( status ) }
		</Button>
	);

	if ( status === 'pending' ) {
		return <Pending site={ site } cancelButton={ cancelButton } />;
	}

	return (
		<MigrationCard
			title={ __( 'We’ve received your migration request' ) }
			description={ __(
				'We will review your site to make sure we have everything we need. Keep an eye on your inbox, we’ll send you emails as we work through the migration. Feel free to reply at any time if you have a question.'
			) }
			decoration={ <StatusIcon status="pending" /> }
			note={ cancelButton }
		>
			<WhatToExpect />
		</MigrationCard>
	);
}

// Before our team has a ticket, cancelling just hands the migration back. After, it withdraws the request, and once
// our team is running it, it only asks them to stop.
function getCancelLabel( status: Site[ 'site_migration' ][ 'status_v2' ] ) {
	if ( status === 'pending' ) {
		return __( 'Continue on my own' );
	}

	return status === 'in_progress' ? __( 'Request cancellation' ) : __( 'Cancel the request' );
}

/**
 * Waiting on the customer to give our team access to their site.
 */
function Pending( { site, cancelButton }: { site: Site; cancelButton: React.ReactNode } ) {
	const { data: migration, isPending } = useQuery( siteWordPressMigrationStatusQuery( site.ID ) );

	// Which copy fits depends on why our team has it, so wait to know.
	if ( isPending ) {
		return null;
	}

	let stoppedBy = undefined;
	if ( migration?.status === 'failed' ) {
		stoppedBy = migration.findings.find( ( { severity } ) => severity === 'failure' );
	}
	const isAfterFailure = !! stoppedBy;

	const sourceAddress = getSourceAddress( migration?.source_url );
	return (
		<MigrationSplitLayout
			title={
				isAfterFailure ? __( 'Something went wrong' ) : __( 'Give our team access to your site' )
			}
			description={
				isAfterFailure
					? withDomain(
							/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
							__(
								'We still can’t connect to <domain />. Give our team access to your site and we’ll move it for you.'
							),
							sourceAddress
						)
					: __(
							'To migrate your site for you, our team needs access to your WordPress site. It only takes a minute.'
						)
			}
			sourceAddress={ sourceAddress }
		>
			{ stoppedBy && <StoppedBy finding={ stoppedBy } phase={ migration?.phase ?? null } /> }
			<Stack direction="column" gap="md" align="stretch">
				<RouterLinkButton
					__next40pxDefaultSize
					variant="primary"
					to="/sites/$siteSlug/migration-overview/share-access"
					params={ { siteSlug: site.slug } }
				>
					{ isAfterFailure ? __( 'Have our team do this' ) : __( 'Share access' ) }
				</RouterLinkButton>
				{ cancelButton }
			</Stack>
		</MigrationSplitLayout>
	);
}

/**
 * The error that stopped the run, and the step it was on.
 */
function StoppedBy( {
	finding,
	phase,
}: {
	finding: WordPressMigrationFinding;
	phase: WordPressMigrationStatus[ 'phase' ];
} ) {
	const step = MIGRATION_STEPS.find( ( { phases } ) => phases.includes( phase ) );

	return (
		<Stack direction="column" gap="xs" className="wordpress-migration__details">
			<Text weight={ 500 }>
				{ sprintf(
					/* translators: %s: what stopped the migration, e.g. "The migration plugin isn’t active on your site". */
					__( 'What stopped the migration: %s' ),
					finding.label
				) }
			</Text>
			<Text>{ finding.message }</Text>
			{ step && (
				<Text variant="muted">
					{
						/* translators: %s: the step the migration was on, e.g. Copying. */
						sprintf( __( 'Step: %s' ), step.label )
					}
				</Text>
			) }
		</Stack>
	);
}

function withDomain( text: string, sourceAddress: string ) {
	return createInterpolateElement( text, {
		domain: <strong>{ sourceAddress }</strong>,
	} );
}
