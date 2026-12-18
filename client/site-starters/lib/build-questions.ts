import { __ } from '@wordpress/i18n';
import type { SiteStarterQuestion } from '@automattic/api-core';

// The build API identifies the site name by its English title.
export function getBuildQuestionTitle( { id, label }: SiteStarterQuestion ) {
	return id === 'site_name' ? 'Site name' : label;
}

/**
 * A build takes any of the answers, or none: without a site name, the copy keeps the starter's.
 */
export function getBuildQuestions( questions: SiteStarterQuestion[] ): SiteStarterQuestion[] {
	const name = questions.find( ( question ) => getBuildQuestionTitle( question ) === 'Site name' );

	return [
		{
			id: 'site_name',
			type: 'text',
			label: name?.label || __( 'Site name' ),
			help: name?.help ?? '',
			placeholder: name?.placeholder ?? '',
			required: false,
		},
		...questions
			.filter( ( question ) => question !== name )
			.map( ( question ) => ( { ...question, required: false } ) ),
	];
}
