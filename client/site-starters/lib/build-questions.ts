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

function isSiteQuestion( question: SiteStarterQuestion ) {
	const title = getBuildQuestionTitle( question );
	return title === 'Site name' || title === 'Site description';
}

/**
 * The site's name and description, neither required, so a visitor can start from the design with no
 * answers at all. The starter's own questions are left to the AI prompt.
 */
export function getSiteQuestions( questions: SiteStarterQuestion[] ): SiteStarterQuestion[] {
	const name = questions.find( ( question ) => getBuildQuestionTitle( question ) === 'Site name' );
	const description = questions.find(
		( question ) => getBuildQuestionTitle( question ) === 'Site description'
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
	];
}

/**
 * A build takes any of the answers, or none: without a site name, the copy keeps the starter's.
 */
export function getBuildQuestions( questions: SiteStarterQuestion[] ): SiteStarterQuestion[] {
	return [
		...getSiteQuestions( questions ),
		...questions
			.filter( ( question ) => ! isSiteQuestion( question ) )
			.map( ( question ) => ( { ...question, required: false } ) ),
	];
}
