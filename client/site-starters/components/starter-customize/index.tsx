import clsx from 'clsx';
import { StarterQuestions } from 'calypso/site-starters/components/starter-questions';
import type { StarterCustomizationState } from 'calypso/site-starters/hooks/use-starter-customization';

import './style.scss';

type StarterCustomizeProps = {
	customization: StarterCustomizationState;
	className?: string;
};

/**
 * The visitor's own details for their copy of the starter.
 */
export function StarterCustomize( { customization, className }: StarterCustomizeProps ) {
	const { questions, answers, updateAnswer } = customization;

	return (
		<div className={ clsx( 'site-starter-customize', className ) }>
			<StarterQuestions questions={ questions } answers={ answers } onChange={ updateAnswer } />
		</div>
	);
}
