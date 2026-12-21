import { Icon, published } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import { Progress } from '@wordpress/ui';
import clsx from 'clsx';
import { useLayoutEffect, useRef, useState } from 'react';
import type { WordPressMigrationStatus } from '@automattic/api-core';

type Phase = WordPressMigrationStatus[ 'phase' ];
type Translate = ReturnType< typeof useI18n >[ '__' ];

// Each stage covers one or more of the run's phases, as on the migration page.
export const getStages = ( __: Translate ): { label: string; phases: Phase[] }[] => [
	{ label: __( 'Verifying' ), phases: [ 'prepare-source', 'prepare-destination', 'preflight' ] },
	{ label: __( 'Copying' ), phases: [ 'migration' ] },
	{ label: __( 'Finishing' ), phases: [ 'cleanup' ] },
];

/**
 * The run's stages: a bar that fills stage by stage, over each stage's state. The stage under way has the server's
 * progress message beside it.
 */
export function MigrationProgress( {
	phase,
	message,
	isFinished,
}: {
	phase?: Phase;
	message?: string;
	isFinished?: boolean;
} ) {
	const { __ } = useI18n();
	const stages = getStages( __ );
	const current = isFinished
		? stages.length
		: Math.max(
				stages.findIndex( ( { phases } ) => phases.includes( phase ?? null ) ),
				0
			);

	return (
		<div className="wordpress-migration-progress">
			<div className="wordpress-migration-progress__bar">
				{ stages.map( ( { label }, index ) => {
					const settledValue = index < current ? 100 : 0;
					return (
						<Progress.Root
							key={ label }
							className="wordpress-migration-progress__segment"
							aria-label={ label }
							// No value slides the indicator back and forth, as the stage under way has no percentage to show.
							value={ index === current ? null : settledValue }
						>
							<Progress.Track className="wordpress-migration-progress__track">
								<Progress.Indicator className="wordpress-migration-progress__indicator" />
							</Progress.Track>
						</Progress.Root>
					);
				} ) }
			</div>
			<ol className="wordpress-migration-progress__stages">
				{ stages.map( ( { label }, index ) => (
					<li
						key={ label }
						className={ clsx( 'wordpress-migration-progress__stage', {
							'is-done': index < current,
							'is-current': index === current,
						} ) }
						aria-current={ index === current ? 'step' : undefined }
					>
						<div className="wordpress-migration-progress__row">
							<span className="wordpress-migration-progress__label">{ label }</span>
							<div className="wordpress-migration-progress__aside">
								{ index < current && (
									<span className="wordpress-migration-progress__detail">
										<Icon icon={ published } size={ 16 } />
										{ __( 'Done' ) }
									</span>
								) }
								{ /* Every stage keeps its slot, so moving to the next eases one shut as the next opens. */ }
								<ProgressMessage message={ index === current ? message : undefined } />
							</div>
						</div>
					</li>
				) ) }
			</ol>
		</div>
	);
}

/**
 * Each new message rolls up into view as the last rolls out, and the slot eases to the new message's height so the
 * stages below move smoothly.
 */
function ProgressMessage( { message }: { message?: string } ) {
	const [ shown, setShown ] = useState( message );
	const [ leaving, setLeaving ] = useState< string | undefined >();
	const shownRef = useRef< HTMLSpanElement >( null );
	const [ height, setHeight ] = useState< number >();

	if ( message !== shown ) {
		setLeaving( shown );
		setShown( message );
	}

	// The height is set rather than left to the content, so it can ease between messages. It's read again as the line
	// rewraps, such as when the window resizes.
	useLayoutEffect( () => {
		const line = shownRef.current;
		if ( ! line ) {
			return setHeight( 0 );
		}
		const observer = new ResizeObserver( () => setHeight( line.offsetHeight ) );
		observer.observe( line );
		return () => observer.disconnect();
	}, [ shown ] );

	return (
		<div role="status" className="wordpress-migration-progress__message" style={ { height } }>
			{ /* Keyed by message, so the outgoing line keeps its node (and any page translation) as it rolls out. */ }
			{ [ leaving, shown ].map(
				( line ) =>
					line && (
						<span
							key={ line }
							ref={ line === shown ? shownRef : undefined }
							aria-hidden={ line === leaving || undefined }
							className={ clsx( 'wordpress-migration-progress__message-line', {
								'is-leaving': line === leaving,
								// Only a message replacing another rolls in; the first one is just there.
								'is-entering': line === shown && leaving,
							} ) }
							onAnimationEnd={ line === leaving ? () => setLeaving( undefined ) : undefined }
						>
							{ line }
						</span>
					)
			) }
		</div>
	);
}
