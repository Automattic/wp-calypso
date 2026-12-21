import { FormLabel } from '@automattic/components';
import { useState } from 'react';
import FormRadio from 'calypso/components/forms/form-radio';
import FormTextInput from 'calypso/components/forms/form-text-input';

const MultipleChoiceAnswer = ( {
	disabled = false,
	answer: { id, answerText, textInput, textInputPrompt, children },
	name,
	isSelected,
	onAnswerChange,
	selectedAnswerText = '',
} ) => {
	const [ textResponse, setTextResponse ] = useState( selectedAnswerText );

	return (
		<FormLabel>
			<FormRadio
				value={ id }
				onChange={ () => {
					onAnswerChange( id, textResponse );
				} }
				name={ name }
				checked={ isSelected }
				disabled={ disabled }
				label={ answerText }
			/>
			{ isSelected && (
				<div className="multiple-choice-question__answer-item-content">
					{ textInput && (
						<FormTextInput
							className="multiple-choice-question__answer-item-text-input"
							value={ textResponse }
							onChange={ ( { target: { value } } ) => {
								onAnswerChange( id, value );
								setTextResponse( value );
							} }
							placeholder={ textInputPrompt ? textInputPrompt : '' }
							disabled={ disabled }
						/>
					) }
					{ children }
				</div>
			) }
		</FormLabel>
	);
};

export default MultipleChoiceAnswer;
