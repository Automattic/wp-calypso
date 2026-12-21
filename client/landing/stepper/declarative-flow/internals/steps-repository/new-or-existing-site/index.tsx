import { PLAN_100_YEARS, getPlan } from '@automattic/calypso-products';
import { WordPressLogo } from '@automattic/components';
import { type OnboardSelect } from '@automattic/data-stores';
import {
	type SelectItem,
	IntentScreen,
	HUNDRED_YEAR_DOMAIN_FLOW,
	HUNDRED_YEAR_PLAN_FLOW,
	StepContainer,
	DOMAIN_FLOW,
	EDUCATION_FLOW,
	STUDENT_FLOW,
	Step,
} from '@automattic/onboarding';
import { Icon, Spinner } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { calendar, globe } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import FormattedHeader from 'calypso/components/formatted-header';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { preventWidows } from 'calypso/lib/formatting';
import { ONBOARD_STORE } from '../../../../stores';
import { shouldUseStepContainerV2 } from '../../../helpers/should-use-step-container-v2';
import { useStudentPlansToExtend } from '../education-extend-plan/use-student-plan-extension';
import HundredYearPlanStepWrapper from '../hundred-year-plan-step-wrapper';
import NewSiteIcon from './icons/new-site';
import { ChoiceType } from './types';
import type { Step as StepType } from '../../types';

import './styles.scss';

type NewOrExistingSiteIntent = SelectItem< ChoiceType >;

const useIntentsForFlow = ( flowName: string ): NewOrExistingSiteIntent[] => {
	const { productCartItems, domainCartItem } = useSelect(
		( select ) => ( {
			signupDomainOrigin: ( select( ONBOARD_STORE ) as OnboardSelect ).getSignupDomainOrigin(),
			domainCartItem: ( select( ONBOARD_STORE ) as OnboardSelect ).getDomainCartItem(),
			productCartItems: ( select( ONBOARD_STORE ) as OnboardSelect ).getProductCartItems(),
		} ),
		[]
	);

	const mergedCartItems = [ domainCartItem, ...( productCartItems ?? [] ) ].filter(
		( item ) => !! item
	);

	const hasDomainOperation = mergedCartItems.some( ( item ) =>
		[ 'domain_transfer', 'domain_map' ].includes( item.product_slug )
	);

	const isCiab = useQuery().get( 'dashboard' ) === 'ciab';

	const translate = useTranslate();
	switch ( flowName ) {
		case HUNDRED_YEAR_PLAN_FLOW:
		case HUNDRED_YEAR_DOMAIN_FLOW:
			return [
				{
					key: 'existing-site',
					title: translate( 'Existing WordPress.com site' ),
					description: (
						<p>
							{ translate( 'Upgrade an existing site to the %(planTitle)s.', {
								args: {
									planTitle: getPlan( PLAN_100_YEARS )?.getTitle() || '',
								},
							} ) }
						</p>
					),
					icon: <WordPressLogo size={ 24 } />,
					value: 'existing-site',
					actionText: translate( 'Select a site' ),
				},
				{
					key: 'new-site',
					title: translate( 'New site' ),
					description: (
						<p>
							{ translate(
								"Craft your legacy from the ground up. We'll be by your side every step of the way."
							) }
						</p>
					),
					icon: <NewSiteIcon />,
					value: 'new-site',
					actionText: translate( 'Start a new site' ),
				},
			];
		case EDUCATION_FLOW:
		case STUDENT_FLOW:
			return [
				{
					key: 'new-site',
					title: translate( 'A new site' ),
					description: <p>{ translate( 'Pick a domain name and start a new site.' ) }</p>,
					icon: <NewSiteIcon />,
					value: 'new-site',
					actionText: translate( 'Create a new site' ),
				},
				{
					key: 'existing-site',
					title: translate( 'One of my free sites' ),
					description: (
						<p>{ translate( 'Upgrade a free site you already have to the Student plan.' ) }</p>
					),
					icon: <WordPressLogo size={ 24 } />,
					value: 'existing-site',
					actionText: translate( 'Select a site' ),
				},
			];
		case DOMAIN_FLOW: {
			const options = [
				{
					key: 'new-site',
					title: translate( 'New site' ),
					description: translate(
						'Customize and launch your site.{{br/}}{{freeDomainPromo}}Free domain for the first year on annual plans.{{/freeDomainPromo}}',
						{
							components: {
								freeDomainPromo: <span className="new-or-existing-site__free-domain-promo" />,
								br: <br aria-hidden="true" />,
							},
						}
					),
					icon: <NewSiteIcon />,
					value: 'new-site',
					actionText: translate( 'Create a new site' ),
				},
				{
					key: 'existing-site',
					title: translate( 'Existing WordPress.com site' ),
					description: translate(
						'Use the domain with a site you already started.{{br/}}{{freeDomainPromo}}Free domain for the first year on annual plans.{{/freeDomainPromo}}',
						{
							components: {
								freeDomainPromo: <span className="new-or-existing-site__free-domain-promo" />,
								br: <br aria-hidden="true" />,
							},
						}
					),
					icon: <WordPressLogo size={ 24 } />,
					value: 'existing-site',
					actionText: translate( 'Select a site' ),
				},
			];

			if ( ! hasDomainOperation && ! isCiab ) {
				options.unshift( {
					key: 'domain',
					title: translate( 'Just buy a domain' ),
					description: translate( 'Add a site later.' ),
					icon: <Icon icon={ globe } />,
					value: 'domain',
					actionText: translate( 'Continue' ),
				} );
			}

			return options as NewOrExistingSiteIntent[];
		}
		default:
			return [];
	}
};

const useIntentsWithStudentPlans = (
	flowName: string
): { intents: NewOrExistingSiteIntent[]; isLoading: boolean } => {
	const intents = useIntentsForFlow( flowName );
	const studentPlans = useStudentPlansToExtend( { enabled: flowName === EDUCATION_FLOW } );
	const translate = useTranslate();

	if ( flowName !== EDUCATION_FLOW ) {
		return { intents, isLoading: false };
	}

	// Without the list (still loading, or the request failed) the choice stays as before: a new
	// site or one of the free sites.
	if ( ! studentPlans.data?.length ) {
		return { intents, isLoading: studentPlans.isLoading };
	}

	// An account with a Student plan extends it instead of buying a second one.
	const note = translate( 'You already have a Student plan. Extend it instead.' );

	return {
		intents: [
			...intents.map( ( intent ) => ( {
				...intent,
				description: (
					<>
						{ intent.description }
						<p>{ note }</p>
					</>
				),
				disabled: true,
			} ) ),
			{
				key: 'extend-plan',
				title: translate( 'An existing Student plan' ),
				description: <p>{ translate( 'Add 12 months to the Student plan you already have.' ) }</p>,
				icon: <Icon icon={ calendar } />,
				value: 'extend-plan',
				actionText: translate( 'Extend my plan' ),
			},
		],
		isLoading: false,
	};
};

const NewOrExistingSiteStep: StepType< { submits: { newExistingSiteChoice: ChoiceType } } > =
	function NewOrExistingSiteStep( { navigation, flow } ) {
		const { submit, goBack } = navigation;
		const translate = useTranslate();

		const { intents, isLoading } = useIntentsWithStudentPlans( flow );

		const onSelect = ( value: ChoiceType ) => {
			submit?.( { newExistingSiteChoice: value } );
		};

		const getHeaderText = () => {
			switch ( flow ) {
				case HUNDRED_YEAR_PLAN_FLOW:
				case HUNDRED_YEAR_DOMAIN_FLOW:
					return translate( 'Start your legacy' );
				case DOMAIN_FLOW:
					return translate( 'Choose how to use your domain' );
				case EDUCATION_FLOW:
				case STUDENT_FLOW:
					return translate( 'Where do you want the Student plan?' );
				default:
					return null;
			}
		};

		const getSubHeaderText = () => {
			switch ( flow ) {
				case DOMAIN_FLOW:
					return translate( 'Don’t worry, you can easily change it later.' );
				default:
					return null;
			}
		};

		if ( shouldUseStepContainerV2( flow ) ) {
			return (
				<Step.CenteredColumnLayout
					columnWidth={ 5 }
					className="step-container-v2--new-or-existing-site"
					topBar={
						<Step.TopBar leftElement={ goBack ? <Step.BackButton onClick={ goBack } /> : null } />
					}
					heading={ <Step.Heading text={ getHeaderText() } subText={ getSubHeaderText() } /> }
				>
					{ isLoading ? (
						<Spinner className="new-or-existing-site__spinner" />
					) : (
						<IntentScreen
							intents={ intents }
							onSelect={ onSelect }
							preventWidows={ preventWidows }
							intentsAlt={ [] }
						/>
					) }
				</Step.CenteredColumnLayout>
			);
		}

		const Container = [ HUNDRED_YEAR_PLAN_FLOW, HUNDRED_YEAR_DOMAIN_FLOW ].includes( flow )
			? HundredYearPlanStepWrapper
			: StepContainer;

		return (
			<Container
				stepContent={
					<IntentScreen
						intents={ intents }
						onSelect={ onSelect }
						preventWidows={ preventWidows }
						intentsAlt={ [] }
					/>
				}
				formattedHeader={
					<FormattedHeader
						brandFont
						headerText={ getHeaderText() }
						subHeaderText={ getSubHeaderText() }
					/>
				}
				justifyStepContent="center"
				stepName="new-or-existing-site"
				flowName={ flow }
				recordTracksEvent={ recordTracksEvent }
				hideBack={ false }
			/>
		);
	};

export default NewOrExistingSiteStep;
