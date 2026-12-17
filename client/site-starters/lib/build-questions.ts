import { __ } from '@wordpress/i18n';
import type { SiteStarterQuestion } from '@automattic/api-core';

// Keep the standard titles stable across locales. The build API identifies the site name by title.
export function getBuildQuestionTitle( { id, label }: SiteStarterQuestion ) {
	switch ( id ) {
		case 'site_name':
			return 'Site name';
		case 'site_description':
			return 'Site description';
		default:
			return label;
	}
}

export function getBuildQuestions( questions: SiteStarterQuestion[] ): SiteStarterQuestion[] {
	const name = questions.find( ( question ) => getBuildQuestionTitle( question ) === 'Site name' );
	const description = questions.find(
		( question ) => getBuildQuestionTitle( question ) === 'Site description'
	);
	const starterQuestions = questions.filter(
		( question ) => question !== name && question !== description
	);

	return [
		{
			id: 'site_name',
			type: 'text',
			label: name?.label || __( 'Site name' ),
			help: name?.help ?? '',
			placeholder: name?.placeholder ?? '',
			required: false,
		},
		{
			id: 'site_description',
			type: 'textarea',
			label: __( 'Site description' ),
			help: description?.help ?? '',
			placeholder: description?.placeholder ?? '',
			required: false,
		},
		// Nothing is required yet: a visitor can start from the design with no answers at all.
		...starterQuestions.map( ( question ) => ( { ...question, required: false } ) ),
	];
}
