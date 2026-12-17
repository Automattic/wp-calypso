import { BaseControl, TextControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Fragment, useId } from 'react';
import TextareaAutosize from 'calypso/components/textarea-autosize';
import { getBuildQuestionTitle } from 'calypso/site-starters/lib/build-questions';
import type { SiteStarterQuestion, SiteStarterQuestionType } from '@automattic/api-core';

import './style.scss';

/**
 * Keyed by question `id`.
 */
export type StarterAnswers = Record< string, string >;

const SUPPORTED_TYPES: readonly string[] = [
	'text',
	'textarea',
] satisfies SiteStarterQuestionType[];

/**
 * The questions this page can show, in order: the API can send types added after this code.
 */
export function getSupportedQuestions( questions: SiteStarterQuestion[] ) {
	return questions.filter( ( { type } ) => SUPPORTED_TYPES.includes( type ) );
}

function QuestionLabel( { label, required }: Pick< SiteStarterQuestion, 'label' | 'required' > ) {
	if ( ! required ) {
		return label;
	}

	return (
		<>
			{ label }
			<span className="site-starter-questions__required" aria-hidden="true">
				{ ' ' }
				{ __( '(Required)' ) }
			</span>
		</>
	);
}

/**
 * Ids come from `useId()`: the ids the controls make themselves count up on the server across
 * requests, so they wouldn't match on hydration.
 */
function QuestionField( {
	question,
	index,
	value,
	onChange,
}: {
	question: SiteStarterQuestion;
	index: number;
	value: string;
	onChange: ( value: string ) => void;
} ) {
	const id = useId();
	const label = <QuestionLabel label={ question.label } required={ question.required } />;
	const help = question.help || undefined;
	const placeholder = question.placeholder || undefined;
	const type = question.type;
	const name = `answers[${ index }][answer]`;

	switch ( type ) {
		case 'text':
			return (
				<TextControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					id={ id }
					name={ name }
					maxLength={ question.id === 'site_name' ? 200 : 2000 }
					pattern={ question.required ? '.*\\S.*' : undefined }
					label={ label }
					help={ help }
					placeholder={ placeholder }
					required={ question.required }
					value={ value }
					onChange={ onChange }
				/>
			);
		case 'textarea':
			// Not TextareaControl, which ignores `id`.
			return (
				<BaseControl id={ id } label={ label } help={ help }>
					<TextareaAutosize
						className="site-starter-questions__textarea"
						id={ id }
						name={ name }
						maxLength={ 2000 }
						rows={ 2 }
						placeholder={ placeholder }
						required={ question.required }
						aria-describedby={ help ? `${ id }__help` : undefined }
						value={ value }
						onChange={ ( event: React.ChangeEvent< HTMLTextAreaElement > ) =>
							onChange( event.target.value )
						}
					/>
				</BaseControl>
			);
		default: {
			const unsupported: never = type;
			return unsupported;
		}
	}
}

type StarterQuestionsProps = {
	questions: SiteStarterQuestion[];
	answers: StarterAnswers;
	onChange: ( id: string, value: string ) => void;
};

/**
 * The starter's questions, in order. Required answers are checked when the user starts from the
 * starter, not while they type.
 */
export function StarterQuestions( { questions, answers, onChange }: StarterQuestionsProps ) {
	const supported = getSupportedQuestions( questions );

	if ( ! supported.length ) {
		return null;
	}

	return (
		<fieldset className="site-starter-questions">
			<legend className="site-starter-questions__legend">
				{ __( 'Tell us about your site' ) }
			</legend>
			{ supported.map( ( question, index ) => (
				<Fragment key={ question.id }>
					<input
						type="hidden"
						name={ `answers[${ index }][title]` }
						value={ getBuildQuestionTitle( question ) }
					/>
					<QuestionField
						question={ question }
						index={ index }
						value={ answers[ question.id ] ?? '' }
						onChange={ ( value ) => onChange( question.id, value ) }
					/>
				</Fragment>
			) ) }
		</fieldset>
	);
}
