import { __ } from '@wordpress/i18n';
import type { SiteStarterQuestion } from '@automattic/api-core';

// The build API identifies the site name by its English title.
export function getBuildQuestionTitle( { id, label }: SiteStarterQuestion ) {
	return id === 'site_name' ? 'Site name' : label;
}

export function getBuildQuestions( questions: SiteStarterQuestion[] ): SiteStarterQuestion[] {
	const name = questions.find( ( question ) => getBuildQuestionTitle( question ) === 'Site name' );
	const starterQuestions = questions.filter( ( question ) => question !== name );

	return [
		{
			id: 'site_name',
			type: 'text',
			label: name?.label || __( 'Site name' ),
			help: name?.help ?? '',
			placeholder: name?.placeholder ?? '',
			required: true,
		},
		...starterQuestions.filter( ( question ) => question.required ),
		...starterQuestions.filter( ( question ) => ! question.required ),
	];
}
