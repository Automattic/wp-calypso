import clsx from 'clsx';
import type { StepMediaItem } from './step-media';
import type { ReactNode } from 'react';

export type ConnectStep = {
	title: string;
	description?: string;
	// Controls for the step, like a key to copy, kept out of the step's own button.
	content?: ReactNode;
	// Shows the content only while the step is selected.
	isContentHidden?: boolean;
	// Shown in the panel beside the steps while this one is selected.
	media?: StepMediaItem;
};

/**
 * What connecting the source takes. Selecting a step marks it, and the panel beside shows it.
 */
export function ConnectSteps( {
	steps,
	selected,
	onSelect,
}: {
	steps: ConnectStep[];
	selected: number;
	onSelect: ( index: number ) => void;
} ) {
	return (
		<ol className="wordpress-migration-step__steps">
			{ steps.map( ( { title, description, content, isContentHidden }, index ) => (
				<li
					key={ index }
					className={ clsx( 'wordpress-migration-step__step', {
						'is-selected': index === selected,
					} ) }
				>
					<button
						type="button"
						className="wordpress-migration-step__step-button"
						aria-pressed={ index === selected }
						onClick={ () => onSelect( index ) }
					>
						<span>{ title }</span>
						{ description && (
							<span className="wordpress-migration-step__step-description">{ description }</span>
						) }
					</button>
					{ content && (
						<div
							className={ clsx( 'wordpress-migration-step__step-content', {
								'is-collapsible': isContentHidden,
							} ) }
							inert={ isContentHidden && index !== selected }
							// Using what's in a step, like copying the key, is choosing that step.
							onFocus={ () => onSelect( index ) }
							onPointerDown={ () => onSelect( index ) }
						>
							{ content }
						</div>
					) }
				</li>
			) ) }
		</ol>
	);
}
