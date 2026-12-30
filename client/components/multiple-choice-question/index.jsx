import { memoize, pick, shuffle } from '@automattic/js-utils';
import { useEffect, useState } from 'react';
import FormFieldset from 'calypso/components/forms/form-fieldset';
import FormLegend from 'calypso/components/forms/form-legend';
import MultipleChoiceAnswer from './answer';

import './style.scss';

const shuffleAnswers = memoize(
	( answers ) => {
		const shuffles = shuffle( answers.filter( ( { doNotShuffle } ) => ! doNotShuffle ) );
		return answers.map( ( answer ) => ( answer.doNotShuffle ? answer : shuffles.pop() ) );
	},
	( answers ) =>
		answers
			.map( ( answer ) => Object.values( pick( answer, 'id', 'doNotShuffle' ) ).join( '_' ) )
			.join( '-' )
);

const MultipleChoiceQuestion = ( {
	disabled = false,
	answers,
	name,
	onAnswerChange,
	question,
	selectedAnswerId,
	selectedAnswerText = '',
	shouldShuffleAnswers = true,
} ) => {
	const [ selectedAnswer, setSelectedAnswer ] = useState( selectedAnswerId );
	const shuffledAnswers = shouldShuffleAnswers ? shuffleAnswers( answers ) : answers;

	useEffect( () => {
		setSelectedAnswer( selectedAnswerId );
	}, [ selectedAnswerId ] );

	return (
		<FormFieldset className="multiple-choice-question" onClick={ ( e ) => e.stopPropagation() }>
			<FormLegend>{ question }</FormLegend>
			<div className="multiple-choice-question__answers">
				{ shuffledAnswers.map( ( answer ) => (
					<MultipleChoiceAnswer
						name={ name }
						key={ answer.id }
						answer={ answer }
						disabled={ disabled }
						isSelected={ selectedAnswer === answer.id }
						onAnswerChange={ ( id, textResponse ) => {
							onAnswerChange( id, textResponse );
							setSelectedAnswer( id );
						} }
						selectedAnswerText={ selectedAnswer === answer.id ? selectedAnswerText : '' }
					/>
				) ) }
			</div>
		</FormFieldset>
	);
};

export default MultipleChoiceQuestion;
