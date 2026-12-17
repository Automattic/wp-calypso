import { Button } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Progress, Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { useState } from 'react';
import { useHelpCenter } from '../../../../app/help-center';
import Grid from '../../../../components/grid';
import Notice from '../../../../components/notice';
import { Text } from '../../../../components/text';
import { MigrationSplitLayout } from './split-layout';
import type { WordPressMigrationStatus } from '@automattic/api-core';
import './style.scss';

type Phase = WordPressMigrationStatus[ 'phase' ];

// The steps a customer sees, each covering one or more of the run's phases.
export const MIGRATION_STEPS: { label: string; phases: Phase[] }[] = [
	{ label: __( 'Verifying' ), phases: [ 'prepare-source', 'prepare-destination', 'preflight' ] },
	{ label: __( 'Copying' ), phases: [ 'migration' ] },
	{ label: __( 'Finishing' ), phases: [ 'cleanup' ] },
];

export function Running( {
	phase,
	progress,
	sourceAddress,
	notificationEmails,
}: {
	phase: Phase;
	progress: WordPressMigrationStatus[ 'progress' ];
	sourceAddress: string;
	notificationEmails: string[];
} ) {
	const { setShowHelpCenter } = useHelpCenter();

	// Only the viewer's own address is listed when they're one of the recipients.
	const [ email ] = notificationEmails;

	const currentStep = MIGRATION_STEPS.findIndex( ( { phases } ) => phases.includes( phase ) );

	return (
		<MigrationSplitLayout
			title={ __( 'Copying your site' ) }
			description={ createInterpolateElement(
				/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
				__(
					'We’re copying <domain /> to WordPress.com. Your current site stays live and unchanged.'
				),
				{ domain: <code className="wordpress-migration__domain">{ sourceAddress }</code> }
			) }
			sourceAddress={ sourceAddress }
		>
			<StepProgress currentStep={ currentStep } message={ progress?.message } />
			<Notice variant="info" title={ __( 'You can close this screen' ) }>
				{ /* Keyed, so losing the email swaps the whole element; avoids a Google Translate DOM crash (react/react#11538). */ }
				<span key={ email ? 'email' : 'background' }>
					{ email
						? createInterpolateElement(
								/* translators: <email /> is the address we notify when the migration is ready, e.g. a@example.com. */
								__( 'We’ll email <email /> when it’s done.' ),
								{ email: <strong>{ email }</strong> }
							)
						: __( 'The migration will continue running in the background.' ) }
				</span>
			</Notice>
			<Button variant="link" onClick={ () => setShowHelpCenter( true ) }>
				{ __( 'Have a question? Contact us' ) }
			</Button>
		</MigrationSplitLayout>
	);
}

/**
 * The steps of a migration, each with its bar, and what the current one is doing. With every step behind it, they all read
 * as done.
 */
export function StepProgress( {
	currentStep,
	message,
}: {
	currentStep: number;
	message?: string;
} ) {
	return (
		<>
			<Grid columns={ MIGRATION_STEPS.length } gap="sm">
				{ MIGRATION_STEPS.map( ( { label }, index ) => {
					const settledValue = index < currentStep ? 100 : 0;
					return (
						<Progress.Root
							key={ label }
							className="wordpress-migration__progress-bar"
							aria-label={ label }
							// No value animates the bar, which marks the step in progress.
							value={ index === currentStep ? null : settledValue }
						>
							<Progress.Track>
								<Progress.Indicator color="var( --wp-admin-theme-color )" />
							</Progress.Track>
						</Progress.Root>
					);
				} ) }
			</Grid>
			<Stack direction="column" gap="md">
				{ MIGRATION_STEPS.map( ( { label }, index ) => (
					<Stack key={ label } gap="md" align="flex-start" justify="space-between">
						<Text>{ label }</Text>
						{ index < currentStep && <Text variant="muted">{ __( 'Done' ) }</Text> }
						{ index === currentStep && message && <ProgressMessage message={ message } /> }
					</Stack>
				) ) }
			</Stack>
		</>
	);
}

function ProgressMessage( { message }: { message: string } ) {
	const [ shown, setShown ] = useState( message );
	const [ leaving, setLeaving ] = useState< string | null >( null );

	if ( message !== shown ) {
		setLeaving( shown );
		setShown( message );
	}

	return (
		<div role="status" className="wordpress-migration__progress-message">
			{ /* Keyed by message, so the outgoing line keeps its node (and any page translation) as it rolls out. */ }
			{ [ leaving, shown ].map(
				( line ) =>
					line && (
						<Text
							key={ line }
							aria-hidden={ line === leaving || undefined }
							variant="muted"
							className={ clsx( 'wordpress-migration__progress-message-line', {
								'is-leaving': line === leaving,
								// Only a message replacing another rolls in; the first one is just there.
								'is-entering': line === shown && leaving,
							} ) }
							onAnimationEnd={ line === leaving ? () => setLeaving( null ) : undefined }
						>
							{ line }
						</Text>
					)
			) }
		</div>
	);
}
