import { useState } from 'react';
import type { SiteStarterQuestion } from '@automattic/api-core';
import type { StarterAnswers } from 'calypso/site-starters/components/starter-questions';

export type StarterCustomizationState = {
	questions: SiteStarterQuestion[];
	answers: StarterAnswers;
	updateAnswer: ( id: string, value: string ) => void;
};

/**
 * The visitor's answers to a starter's questions, kept while they move between the page's views.
 */
export function useStarterCustomization(
	questions: SiteStarterQuestion[]
): StarterCustomizationState {
	const [ answers, setAnswers ] = useState< StarterAnswers >( {} );

	return {
		questions,
		answers,
		updateAnswer: ( id, value ) => setAnswers( ( current ) => ( { ...current, [ id ]: value } ) ),
	};
}
