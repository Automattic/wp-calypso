import { StarterQuestions } from 'calypso/site-starters/components/starter-questions';
import { useSiteStartersContext } from 'calypso/site-starters/context';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import { getStarterBuildPath } from 'calypso/site-starters/paths';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import type { StarterCustomizationState } from 'calypso/site-starters/hooks/use-starter-customization';

import './style.scss';

type StarterCustomizeProps = {
	slug: string;
	customization: StarterCustomizationState;
};

/**
 * The visitor's own details for their copy of the starter.
 */
export function StarterCustomize( { slug, customization }: StarterCustomizeProps ) {
	const { formId, questions, answers, updateAnswer } = customization;
	const { locale } = useSiteStartersContext();
	const isLoggedIn = useSelector( isUserLoggedIn );
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const fields = (
		<StarterQuestions questions={ questions } answers={ answers } onChange={ updateAnswer } />
	);

	if ( ! formId ) {
		return <div className="site-starter-customize">{ fields }</div>;
	}

	return (
		<form
			id={ formId }
			className="site-starter-customize"
			method="post"
			action={ getStarterBuildPath( 'starters', isLoggedIn ? undefined : locale ) }
			onSubmit={ () => recordSiteStartersEvent( 'calypso_site_starters_start_click' ) }
		>
			<input type="hidden" name="starter" value={ slug } />
			{ fields }
		</form>
	);
}
