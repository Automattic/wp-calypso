import { isEnabled } from '@automattic/calypso-config';
import { useId, useState } from 'react';
import { getBuildQuestions } from 'calypso/site-starters/lib/build-questions';
import type { SiteStarterQuestion } from '@automattic/api-core';
import type { StarterAnswers } from 'calypso/site-starters/components/starter-questions';

export type StarterCustomizationState = {
	formId?: string;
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
	const formId = useId();
	const canBuild = isEnabled( 'site-spec/example-runs' );
	const [ answers, setAnswers ] = useState< StarterAnswers >( {} );

	return {
		formId: canBuild ? formId : undefined,
		questions: canBuild ? getBuildQuestions( questions ) : questions,
		answers,
		updateAnswer: ( id, value ) => setAnswers( ( current ) => ( { ...current, [ id ]: value } ) ),
	};
}
