/**
 * The signup-v3 steps, in a header strip across the form card:
 * "1. About you → 2. Your agency → 3. Your goals". Earlier steps are buttons
 * that go back to them (there is no separate Back button).
 */
import clsx from 'clsx';

type Props = {
	labels: string[];
	// 1-based index of the current step.
	currentStep: number;
	onSelect: ( step: number ) => void;
};

export default function StepProgress( { labels, currentStep, onSelect }: Props ) {
	return (
		<ol className="a4a-signup-v3-progress">
			{ labels.map( ( label, index ) => {
				const step = index + 1;
				// On a phone only the current step keeps its name (style.scss).
				const text = (
					<span>
						{ step }.<span className="a4a-signup-v3-progress-label"> { label }</span>
					</span>
				);
				return (
					<li
						key={ label }
						className={ clsx( 'a4a-signup-v3-progress-step', {
							'is-current': step === currentStep,
							'is-done': step < currentStep,
						} ) }
						aria-current={ step === currentStep ? 'step' : undefined }
					>
						{ step < currentStep ? (
							<button type="button" onClick={ () => onSelect( step ) }>
								{ text }
							</button>
						) : (
							text
						) }
					</li>
				);
			} ) }
		</ol>
	);
}
